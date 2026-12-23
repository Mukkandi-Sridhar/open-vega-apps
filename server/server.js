#!/usr/bin/env node
// Send to TV: a small home server that lets a phone (or any browser) send
// videos to the Open Player app on the Fire TV Stick.
//
//   Phone  --upload-->  this server (on your computer)  --stream-->  TV player
//
// It also makes "loud" copies of a video's audio (150% / 200% / 300%) with a
// limiter, so the TV can play louder sound with no lip-sync delay.
// No npm packages needed. Needs ffmpeg + ffprobe for loud copies, thumbnails
// and durations (it still works without them, just without those extras).

'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const {spawn} = require('child_process');

const PORT = Number(process.env.PORT || 8090);
const MEDIA_DIR = path.resolve(
  process.env.MEDIA_DIR ||
    path.join(os.homedir(), process.platform === 'linux' ? 'Videos' : 'Movies', 'SendToTV'),
);
const CACHE_DIR = path.join(MEDIA_DIR, '.send-to-tv');
const PAGE = path.join(__dirname, 'public', 'index.html');
// The Fire TV's video player refuses plain http://, so media is also served
// over https using the public *.local-ip.sh certificate. A name like
// 10-0-0-5.local-ip.sh resolves to 10.0.0.5, so traffic stays on the LAN.
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443);
const CERT_DIR = path.join(__dirname, 'certs');
let HTTPS_ON = false;

/** https base URL for the IPv4 address the client used to reach us, or ''. */
function httpsBase(hostHeader) {
  if (!HTTPS_ON) return '';
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d+)?$/.exec(String(hostHeader || ''));
  if (!m) return '';
  return `https://${m[1]}-${m[2]}-${m[3]}-${m[4]}.local-ip.sh:${HTTPS_PORT}`;
}

function withBase(items, base) {
  if (!base) return items;
  const fix = (u) => (u && u.startsWith('/') ? base + u : u);
  return items.map((it) => {
    const boosts = {};
    for (const [k, b] of Object.entries(it.boosts)) boosts[k] = b && b.url ? {...b, url: fix(b.url)} : b;
    return {...it, url: fix(it.url), thumb: fix(it.thumb), subtitle: fix(it.subtitle), boosts};
  });
}

const VIDEO_EXT = new Set([
  '.mp4', '.m4v', '.mkv', '.mov', '.webm', '.avi', '.ts', '.flv', '.3gp', '.mpg', '.mpeg', '.wmv',
]);
const AUDIO_EXT = new Set(['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.opus']);
const SUB_EXT = new Set(['.srt', '.vtt', '.ass', '.ssa']);
const BOOST_LEVELS = [150, 200, 300];

const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime',
  '.webm': 'video/webm', '.avi': 'video/x-msvideo', '.ts': 'video/mp2t', '.flv': 'video/x-flv',
  '.3gp': 'video/3gpp', '.mpg': 'video/mpeg', '.mpeg': 'video/mpeg', '.wmv': 'video/x-ms-wmv',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac',
  '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
  '.vtt': 'text/vtt; charset=utf-8', '.srt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.html': 'text/html; charset=utf-8',
};

// ---------- helpers ----------

/** Only answer to names that really mean this computer (stops DNS rebinding). */
function hostAllowed(hostHeader) {
  const host = String(hostHeader || '').toLowerCase().replace(/:\d+$/, '');
  return (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host === 'localhost' ||
    host === os.hostname().toLowerCase() ||
    host.endsWith('.local') ||
    /^\d{1,3}(-\d{1,3}){3}\.local-ip\.sh$/.test(host)
  );
}

/** Browsers send Origin on cross-site requests; the TV app sends none. */
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

/** Sends (part of) a file; a read error drops this connection, not the server. */
function streamFile(res, file, options) {
  const stream = fs.createReadStream(file, options);
  stream.on('error', (e) => {
    log('Read error:', e.message);
    res.destroy();
  });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

/** Keep names safe: no folders, no hidden files, no odd characters. */
function safeName(name) {
  const base = path.basename(String(name || '')).normalize('NFC');
  const cleaned = base.replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').replace(/^\.+/, '').trim();
  return cleaned.slice(0, 180) || `file-${Date.now()}`;
}

/** A path inside MEDIA_DIR for a plain file name, or null if it tries to escape. */
function mediaPath(name) {
  const n = safeName(name);
  const p = path.join(MEDIA_DIR, n);
  return path.dirname(p) === MEDIA_DIR ? p : null;
}

function kindOf(name) {
  const ext = path.extname(name).toLowerCase();
  if (VIDEO_EXT.has(ext)) return 'video';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (SUB_EXT.has(ext)) return 'sub';
  return null;
}

const stem = (name) => name.slice(0, name.length - path.extname(name).length);
const exists = (p) => fsp.access(p).then(() => true, () => false);

function hasTool(cmd) {
  return new Promise((resolve) => {
    const p = spawn(cmd, ['-version'], {stdio: 'ignore'});
    p.on('error', () => resolve(false));
    p.on('close', (code) => resolve(code === 0));
  });
}

function run(cmd, args, onStderr) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, {stdio: ['ignore', 'pipe', 'pipe']});
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => {
      err += d;
      if (err.length > 20000) err = err.slice(-10000);
      if (onStderr) onStderr(String(d));
    });
    p.on('error', reject);
    p.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${code}: ${err.slice(-400)}`)),
    );
  });
}

function lanAddresses() {
  const list = [];
  for (const [ifname, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) list.push({ifname, address: a.address});
    }
  }
  // Wi-Fi / Ethernet first.
  return list.sort((a, b) => (a.ifname.startsWith('en') ? -1 : 0) - (b.ifname.startsWith('en') ? -1 : 0));
}

// ---------- media info (cached) ----------

let FFMPEG = false;
const probeCache = new Map(); // name -> {mtime, info}

async function probe(file) {
  if (!FFMPEG) return {};
  try {
    const out = await run('ffprobe', [
      '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
    ]);
    const j = JSON.parse(out);
    const v = (j.streams || []).find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
    const audio = (j.streams || []).filter((s) => s.codec_type === 'audio');
    const subs = (j.streams || []).filter((s) => s.codec_type === 'subtitle');
    return {
      duration: Number(j.format?.duration) || 0,
      width: v?.width || 0,
      height: v?.height || 0,
      videoCodec: v?.codec_name || '',
      audioCodecs: audio.map((a) => a.codec_name),
      audioTracks: audio.map((a, i) => ({
        index: i,
        codec: a.codec_name,
        channels: a.channels,
        language: a.tags?.language || '',
        title: a.tags?.title || '',
      })),
      embeddedSubs: subs.map((s, i) => ({
        index: i,
        codec: s.codec_name,
        language: s.tags?.language || '',
        title: s.tags?.title || '',
      })),
    };
  } catch (e) {
    return {error: 'probe failed'};
  }
}

async function infoFor(name, stat) {
  const cached = probeCache.get(name);
  if (cached && cached.mtime === stat.mtimeMs) return cached.info;
  const info = await probe(path.join(MEDIA_DIR, name));
  probeCache.set(name, {mtime: stat.mtimeMs, info});
  return info;
}

async function makeThumb(name, duration) {
  if (!FFMPEG) return null;
  const out = path.join(CACHE_DIR, `${stem(name)}.thumb.jpg`);
  if (await exists(out)) return out;
  const at = duration > 30 ? Math.min(60, duration * 0.1) : 1;
  try {
    await run('ffmpeg', [
      '-v', 'error', '-y', '-ss', String(at), '-i', path.join(MEDIA_DIR, name),
      '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', out,
    ]);
    return out;
  } catch {
    return null;
  }
}

/** Converts a .srt/.ass next to the video into .vtt for the TV. */
async function subtitleFor(name) {
  const s = stem(name);
  for (const ext of ['.vtt', '.srt', '.ass', '.ssa']) {
    const src = path.join(MEDIA_DIR, s + ext);
    if (!(await exists(src))) continue;
    if (ext === '.vtt') return {file: src, url: `/media/${encodeURIComponent(s + ext)}`};
    const out = path.join(CACHE_DIR, `${s}.vtt`);
    if (!(await exists(out)) && FFMPEG) {
      try {
        await run('ffmpeg', ['-v', 'error', '-y', '-i', src, out]);
      } catch {
        continue;
      }
    }
    if (await exists(out)) return {file: out, url: `/cache/${encodeURIComponent(`${s}.vtt`)}`};
  }
  return null;
}

// ---------- loud copies ----------

const jobs = new Map(); // `${name}|${level}` -> {state, progress, error}

const isMp4 = (name) => ['.mp4', '.m4v', '.mov'].includes(path.extname(name).toLowerCase());
const boostFile = (name, level) =>
  path.join(CACHE_DIR, `${stem(name)}.boost${level}.${isMp4(name) ? 'mp4' : 'mkv'}`);

/**
 * Re-encodes only the audio, louder, with a limiter so loud parts don't
 * crackle. Video, subtitles and extra audio tracks are copied untouched, so
 * it's quick and picture quality is identical.
 */
async function startBoost(name, level) {
  const key = `${name}|${level}`;
  const existing = jobs.get(key);
  if (existing && (existing.state === 'running' || existing.state === 'queued')) return existing;
  const out = boostFile(name, level);
  if (await exists(out)) return {state: 'done', progress: 1};
  if (!FFMPEG) return {state: 'error', error: 'ffmpeg is not installed on the computer'};

  const job = {state: 'queued', progress: 0, error: ''};
  jobs.set(key, job);
  enqueue(async () => {
    job.state = 'running';
    const src = path.join(MEDIA_DIR, name);
    const tmp = `${out}.part${path.extname(out)}`;
    const st = await fsp.stat(src);
    const info = await infoFor(name, st);
    const total = info.duration || 0;
    const gain = (level / 100).toFixed(2);
    const channels = Math.max(0, ...(info.audioTracks || []).map((a) => a.channels || 0));
    // Surround (5.1/7.1): fold down to stereo with the centre (dialogue)
    // channel strongest. Mono/stereo: keep the layout as it is (forcing mono
    // to stereo would cost 3 dB).
    const downmix =
      channels > 2
        ? 'pan=stereo|FL<FC+0.75*FL+0.5*SL+0.5*BL+0.3*LFE|FR<FC+0.75*FR+0.5*SR+0.5*BR+0.3*LFE,'
        : '';
    const loudnessFix = channels > 2 ? 'volume=2.2,' : ''; // the fold-down above normalises down
    log(`Making ${level}% loud copy of ${name}`);
    try {
      await run(
        'ffmpeg',
        [
          '-v', 'error', '-stats', '-y', '-i', src,
          '-map', '0:v?', '-map', '0:a?', ...(isMp4(name) ? [] : ['-map', '0:s?']),
          '-c:v', 'copy', '-c:s', 'copy',
          ...(isMp4(name) ? ['-movflags', '+faststart'] : []),
          // Louder + a soft limiter (look-ahead), stereo AAC at high bitrate.
          '-af',
          `${downmix}${loudnessFix}volume=${gain},alimiter=limit=0.97:attack=5:release=60:level=disabled`,
          '-c:a', 'aac', '-b:a', '256k',
          '-max_muxing_queue_size', '4096',
          tmp,
        ],
        (chunk) => {
          const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(chunk);
          if (m && total) {
            const t = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
            job.progress = Math.min(0.99, t / total);
          }
        },
      );
      await fsp.rename(tmp, out);
      job.state = 'done';
      job.progress = 1;
      log(`Loud copy ready: ${path.basename(out)}`);
    } catch (e) {
      job.state = 'error';
      job.error = String(e.message || e).slice(0, 300);
      await fsp.rm(tmp, {force: true});
      log(`Loud copy failed for ${name}: ${job.error}`);
    }
  });
  return job;
}

// One ffmpeg encode at a time so the computer stays responsive.
let chain = Promise.resolve();
function enqueue(task) {
  chain = chain.then(task, task).catch(() => {});
}

// ---------- TV-friendly MP4 ----------
// The Fire TV's player stalls on MKV (and other containers) over the network,
// so every non-MP4 video is turned into an MP4. Video and AAC audio are copied
// untouched (quick, same quality); other audio (AC3/DTS/...) becomes AAC. The
// first text subtitle track is saved as a .vtt next to it. The original goes
// to .send-to-tv/originals.

const converting = new Map(); // original name -> {progress, error, boost}
const ORIGINALS = path.join(CACHE_DIR, 'originals');
const TEXT_SUBS = new Set(['subrip', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);

const needsMp4 = (name) => kindOf(name) === 'video' && !isMp4(name);

async function freeName(base, ext) {
  let candidate = path.join(MEDIA_DIR, `${base}${ext}`);
  for (let i = 2; await exists(candidate); i++) candidate = path.join(MEDIA_DIR, `${base} (${i})${ext}`);
  return candidate;
}

function startConvert(name, boost = 0) {
  if (!FFMPEG || converting.has(name)) return;
  const state = {progress: 0, error: '', boost};
  converting.set(name, state);
  enqueue(async () => {
    const src = path.join(MEDIA_DIR, name);
    if (!(await exists(src))) {
      converting.delete(name);
      return;
    }
    const st = await fsp.stat(src);
    const info = await infoFor(name, st);
    const vcodec = info.videoCodec || '';
    const copyVideo = ['h264', 'hevc'].includes(vcodec);
    const allAac = (info.audioCodecs || []).every((c) => c === 'aac');
    const out = await freeName(stem(name), '.mp4');
    const tmp = path.join(CACHE_DIR, `${path.basename(out)}.part.mp4`);
    log(`Preparing ${name} for the TV (${copyVideo ? 'copy video' : 're-encode video'}, ${allAac ? 'copy audio' : 'audio to AAC'})`);
    try {
      await run(
        'ffmpeg',
        [
          '-v', 'error', '-stats', '-y', '-i', src,
          '-map', '0:v:0', '-map', '0:a?',
          ...(copyVideo ? ['-c:v', 'copy'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20']),
          ...(vcodec === 'hevc' ? ['-tag:v', 'hvc1'] : []),
          ...(allAac ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '256k']),
          '-sn', '-movflags', '+faststart', '-max_muxing_queue_size', '4096',
          tmp,
        ],
        (chunk) => {
          const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(chunk);
          if (m && info.duration) {
            const t = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
            state.progress = Math.min(0.99, t / info.duration);
          }
        },
      );
      // Keep the first text subtitle track as .vtt (if there's no .srt/.vtt already).
      const subIdx = (info.embeddedSubs || []).findIndex((s) => TEXT_SUBS.has(s.codec));
      const vtt = path.join(MEDIA_DIR, `${stem(path.basename(out))}.vtt`);
      if (subIdx >= 0 && !(await subtitleFor(path.basename(out)))) {
        await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-map', `0:s:${subIdx}`, vtt]).catch(() => {});
      }
      await fsp.rename(tmp, out);
      await fsp.mkdir(ORIGINALS, {recursive: true});
      await fsp.rename(src, path.join(ORIGINALS, name));
      // Its old thumbnail / louder copies belong to the original file.
      const s = stem(name);
      for (const f of await fsp.readdir(CACHE_DIR).catch(() => [])) {
        if (f.startsWith(`${s}.`) && /\.(thumb\.jpg|boost\d+\.mkv|vtt)$/.test(f)) {
          await fsp.rm(path.join(CACHE_DIR, f), {force: true});
        }
      }
      probeCache.delete(name);
      converting.delete(name);
      log(`Ready for the TV: ${path.basename(out)}`);
      if (BOOST_LEVELS.includes(state.boost)) startBoost(path.basename(out), state.boost);
    } catch (e) {
      state.error = String(e.message || e).slice(0, 300);
      await fsp.rm(tmp, {force: true});
      log(`Couldn't prepare ${name}: ${state.error}`);
    }
  });
}

/** Converts anything already in the folder that isn't MP4 yet. */
async function convertExisting() {
  for (const name of await fsp.readdir(MEDIA_DIR).catch(() => [])) {
    if (!name.startsWith('.') && needsMp4(name)) startConvert(name);
  }
}

// ---------- listing ----------

async function listMedia() {
  const names = await fsp.readdir(MEDIA_DIR).catch(() => []);
  const items = [];
  for (const name of names) {
    if (name.startsWith('.') || name.endsWith('.part')) continue;
    const kind = kindOf(name);
    if (kind !== 'video' && kind !== 'audio') continue;
    const p = path.join(MEDIA_DIR, name);
    let st;
    try {
      st = await fsp.stat(p);
    } catch {
      continue;
    }
    if (!st.isFile()) continue;
    const info = await infoFor(name, st);
    const boosts = {};
    for (const level of BOOST_LEVELS) {
      const key = `${name}|${level}`;
      const job = jobs.get(key);
      if (await exists(boostFile(name, level))) {
        boosts[level] = {
          state: 'done',
          url: `/cache/${encodeURIComponent(path.basename(boostFile(name, level)))}`,
        };
      } else if (job) {
        boosts[level] = {state: job.state, progress: job.progress, error: job.error};
      }
    }
    const thumb = kind === 'video' ? await makeThumb(name, info.duration || 0) : null;
    const sub = await subtitleFor(name);
    items.push({
      id: name,
      name: stem(name),
      file: name,
      kind,
      size: st.size,
      added: st.mtimeMs,
      url: `/media/${encodeURIComponent(name)}`,
      thumb: thumb ? `/cache/${encodeURIComponent(path.basename(thumb))}` : null,
      subtitle: sub ? sub.url : null,
      boosts,
      preparing: converting.has(name)
        ? {progress: converting.get(name).progress, error: converting.get(name).error}
        : null,
      ...info,
    });
  }
  items.sort((a, b) => b.added - a.added);
  return items;
}

// ---------- HTTP ----------

function send(res, code, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  const data = isObj ? JSON.stringify(body) : body;
  res.writeHead(code, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

/** Streams a file with HTTP Range support (needed for seeking on the TV). */
async function serveFile(req, res, file) {
  let st;
  try {
    st = await fsp.stat(file);
  } catch {
    return send(res, 404, 'Not found');
  }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  const common = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
  };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? Number(m[1]) : 0;
    let end = m && m[2] ? Number(m[2]) : st.size - 1;
    if (m && !m[1] && m[2]) {
      start = Math.max(0, st.size - Number(m[2]));
      end = st.size - 1;
    }
    if (start >= st.size || end < start) {
      res.writeHead(416, {'Content-Range': `bytes */${st.size}`});
      return res.end();
    }
    end = Math.min(end, st.size - 1);
    res.writeHead(206, {
      ...common,
      'Content-Range': `bytes ${start}-${end}/${st.size}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') return res.end();
    streamFile(res, file, {start, end});
    return;
  }
  res.writeHead(200, {...common, 'Content-Length': st.size});
  if (req.method === 'HEAD') return res.end();
  streamFile(res, file);
}

/** Upload: the phone sends the raw file as the request body. */
async function handleUpload(req, res, url) {
  const name = safeName(url.searchParams.get('name'));
  const kind = kindOf(name);
  if (!kind) return send(res, 400, {error: 'Only video, audio or subtitle files can be sent.'});
  let target = mediaPath(name);
  if (!target) return send(res, 400, {error: 'Bad file name'});
  // Don't overwrite: add " (2)", " (3)", ...
  for (let i = 2; await exists(target); i++) {
    target = mediaPath(`${stem(name)} (${i})${path.extname(name)}`);
  }
  const part = `${target}.part`;
  const out = fs.createWriteStream(part);
  let received = 0;
  req.on('data', (d) => (received += d.length));
  req.pipe(out);
  out.on('finish', async () => {
    const expected = Number(req.headers['content-length'] || 0);
    if (expected && received !== expected) {
      await fsp.rm(part, {force: true});
      return send(res, 400, {error: 'Upload was cut off. Please try again.'});
    }
    await fsp.rename(part, target);
    const finalName = path.basename(target);
    log(`Received ${finalName} (${(received / 1048576).toFixed(1)} MB)`);
    const boost = Number(url.searchParams.get('boost') || 0);
    if (needsMp4(finalName)) startConvert(finalName, boost);
    else if (kind !== 'sub' && BOOST_LEVELS.includes(boost)) startBoost(finalName, boost);
    send(res, 200, {ok: true, file: finalName});
  });
  const fail = async () => {
    out.destroy();
    await fsp.rm(part, {force: true});
  };
  req.on('aborted', fail);
  out.on('error', async (e) => {
    await fail();
    send(res, 500, {error: String(e.message)});
  });
}

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 100000) throw new Error('too big');
  }
  return body ? JSON.parse(body) : {};
}

/** Moves a video to the system Trash rather than deleting it for good. */
async function moveToTrash(file, name) {
  const stamped = `${Date.now()}-${name}`;
  try {
    if (process.platform === 'linux') {
      // freedesktop.org Trash: the file, plus a note of where it came from.
      const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
      const trash = path.join(data, 'Trash');
      await fsp.mkdir(path.join(trash, 'files'), {recursive: true, mode: 0o700});
      await fsp.mkdir(path.join(trash, 'info'), {recursive: true, mode: 0o700});
      const info = path.join(trash, 'info', `${stamped}.trashinfo`);
      const from = file.split(path.sep).map(encodeURIComponent).join('/');
      const when = new Date().toISOString().slice(0, 19);
      await fsp.writeFile(info, `[Trash Info]\nPath=${from}\nDeletionDate=${when}\n`);
      await fsp.rename(file, path.join(trash, 'files', stamped)).catch(async (e) => {
        await fsp.rm(info, {force: true});
        throw e;
      });
    } else {
      await fsp.rename(file, path.join(os.homedir(), '.Trash', stamped));
    }
  } catch {
    // No Trash, or it is on another disk: keep it in a "deleted" folder instead.
    const keep = path.join(CACHE_DIR, 'deleted');
    await fsp.mkdir(keep, {recursive: true});
    await fsp.rename(file, path.join(keep, stamped));
  }
}

async function handler(req, res) {
  let url;
  let shown; // decoded path, for the log
  try {
    url = new URL(req.url, 'http://x');
    shown = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, 'Bad address');
  }
  if (!hostAllowed(req.headers.host) || !originAllowed(req)) {
    return send(res, 403, {error: 'Not allowed from this address'});
  }
  const p = url.pathname;
  const t0 = Date.now();
  if (process.env.LOG_REQUESTS !== '0') {
    res.on('finish', () =>
      log(
        `${req.socket.remoteAddress?.replace('::ffff:', '')} ${req.method} ${shown}` +
          `${req.headers.range ? ` [${req.headers.range}]` : ''} -> ${res.statusCode} ${Date.now() - t0}ms` +
          ` ua="${String(req.headers['user-agent'] || '').slice(0, 60)}"`,
      ),
    );
    if (p.startsWith('/media/') || p.startsWith('/cache/')) {
      log(`START ${req.method} ${shown.slice(0, 60)} range=${req.headers.range || 'none'}`);
    }
    res.on('close', () => {
      if (!res.writableFinished) {
        const sent = req.socket.bytesWritten || 0;
        log(`CLOSED early ${shown.slice(0, 50)} range=${req.headers.range || 'none'} sent~${(sent / 1048576).toFixed(1)}MB after ${Date.now() - t0}ms`);
      }
    });
  }
  try {
    if (p === '/' || p === '/index.html') {
      return send(res, 200, await fsp.readFile(PAGE), {'Content-Type': MIME['.html']});
    }
    if (p === '/api/ping') {
      return send(res, 200, {app: 'send-to-tv', version: 1, name: os.hostname(), ffmpeg: FFMPEG});
    }
    if (p === '/api/list' && req.method === 'GET') {
      const forPhone = url.searchParams.get('rel') === '1';
      let items = await listMedia();
      // The TV only sees files it can play smoothly; the phone page sees everything.
      if (!forPhone) items = withBase(items.filter((i) => !i.preparing), httpsBase(req.headers.host));
      return send(res, 200, {items, boostLevels: BOOST_LEVELS});
    }
    if (p === '/api/upload' && req.method === 'POST') return handleUpload(req, res, url);
    if (p === '/api/boost' && req.method === 'POST') {
      const {file, level} = await readJson(req);
      const name = safeName(file);
      if (!BOOST_LEVELS.includes(Number(level))) return send(res, 400, {error: 'Bad level'});
      if (!(await exists(path.join(MEDIA_DIR, name)))) return send(res, 404, {error: 'No such file'});
      return send(res, 200, await startBoost(name, Number(level)));
    }
    if (p === '/api/delete' && req.method === 'POST') {
      const {file} = await readJson(req);
      const name = safeName(file);
      const target = mediaPath(name);
      if (!target || !(await exists(target))) return send(res, 404, {error: 'No such file'});
      await moveToTrash(target, name);
      const s = stem(name);
      for (const f of await fsp.readdir(CACHE_DIR).catch(() => [])) {
        if (f.startsWith(`${s}.`)) await fsp.rm(path.join(CACHE_DIR, f), {force: true});
      }
      probeCache.delete(name);
      log(`Moved to Trash: ${name}`);
      return send(res, 200, {ok: true});
    }
    if (p.startsWith('/media/') || p.startsWith('/cache/')) {
      const dir = p.startsWith('/media/') ? MEDIA_DIR : CACHE_DIR;
      const name = decodeURIComponent(p.slice(7));
      if (name.includes('/') || name.startsWith('.')) return send(res, 400, 'Bad path');
      return serveFile(req, res, path.join(dir, name));
    }
    send(res, 404, 'Not found');
  } catch (e) {
    log('Error:', e.message);
    if (!res.headersSent) send(res, 500, {error: 'Server error'});
  }
}

const server = http.createServer(handler);

(async () => {
  await fsp.mkdir(CACHE_DIR, {recursive: true});
  FFMPEG = (await hasTool('ffmpeg')) && (await hasTool('ffprobe'));
  convertExisting();
  try {
    const key = fs.readFileSync(path.join(CERT_DIR, 'server.key'));
    const cert = fs.readFileSync(path.join(CERT_DIR, 'server.pem'));
    https.createServer({key, cert}, handler).listen(HTTPS_PORT, '0.0.0.0');
    HTTPS_ON = true;
  } catch (e) {
    console.log(`  (https off: ${e.message})`);
    console.log('  The Fire TV needs https to play videos. Run: server/get-cert.sh');
  }
  server.listen(PORT, '0.0.0.0', () => {
    console.log('\n  Send to TV is running.\n');
    console.log(`  Videos folder: ${MEDIA_DIR}`);
    console.log(`  ffmpeg: ${FFMPEG ? 'found (loud copies + thumbnails on)' : 'NOT found'}\n`);
    console.log('  On your phone (same Wi-Fi), open:');
    for (const a of lanAddresses()) console.log(`    http://${a.address}:${PORT}`);
    console.log(`  https for the TV player: ${HTTPS_ON ? `on, port ${HTTPS_PORT}` : 'OFF'}`);
    console.log('\n  In Open Player on the TV, use the same address.\n');
  });
})();
