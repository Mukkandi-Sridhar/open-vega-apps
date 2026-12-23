'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');

const PORT = 18090;
const media = fs.mkdtempSync(path.join(os.tmpdir(), 'send-test-'));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'send-home-'));
let child;

function request(method, url, {headers = {}, body} = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({host: '127.0.0.1', port: PORT, method, path: url, headers}, (res) => {
      const chunks = [];
      res.on('data', (d) => chunks.push(d));
      res.on('end', () =>
        resolve({status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString()}),
      );
    });
    req.on('error', reject);
    req.end(body);
  });
}

test.before(async () => {
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: {...process.env, HOME: home, XDG_DATA_HOME: path.join(home, 'data'), PORT: String(PORT), HTTPS_PORT: '18443', MEDIA_DIR: media},
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try {
      await request('GET', '/api/ping');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('server did not start');
});

test.after(() => {
  child.kill();
  fs.rmSync(media, {recursive: true, force: true});
  fs.rmSync(home, {recursive: true, force: true});
});

test('uploads, then serves whole files and ranges', async () => {
  const up = await request('POST', '/api/upload?name=song.mp3', {body: '0123456789'});
  assert.equal(up.status, 200);
  assert.equal((await request('GET', '/media/song.mp3')).text, '0123456789');
  const part = await request('GET', '/media/song.mp3', {headers: {Range: 'bytes=2-4'}});
  assert.equal(part.status, 206);
  assert.equal(part.text, '234');
  assert.equal(part.headers['content-range'], 'bytes 2-4/10');
});

test('keeps uploads inside the media folder and refuses other file types', async () => {
  const up = await request('POST', `/api/upload?name=${encodeURIComponent('../../escape.mp3')}`, {body: 'x'});
  assert.equal(JSON.parse(up.text).file, 'escape.mp3');
  assert.ok(fs.existsSync(path.join(media, 'escape.mp3')));
  assert.equal((await request('POST', '/api/upload?name=run.sh', {body: 'x'})).status, 400);
  assert.equal((await request('GET', '/media/..%2F..%2Fetc%2Fpasswd')).status, 400);
});

test('refuses other websites and unknown host names', async () => {
  const evil = await request('POST', '/api/delete', {
    headers: {Origin: 'https://evil.example'},
    body: JSON.stringify({file: 'song.mp3'}),
  });
  assert.equal(evil.status, 403);
  assert.ok(fs.existsSync(path.join(media, 'song.mp3')));
  assert.equal((await request('GET', '/api/list', {headers: {Host: 'evil.example'}})).status, 403);
  const own = await request('GET', '/api/list', {headers: {Origin: `http://127.0.0.1:${PORT}`}});
  assert.equal(own.status, 200);
});

test('survives a malformed address', async () => {
  assert.equal((await request('GET', '/%E0%A4%A')).status, 400);
  assert.equal((await request('GET', '/api/ping')).status, 200);
});

test('deleting moves the file to the Trash, and never loses it', async () => {
  const linux = process.platform === 'linux';
  const trash = linux ? path.join(home, 'data', 'Trash', 'files') : path.join(home, '.Trash');
  if (!linux) fs.mkdirSync(trash);
  await request('POST', '/api/upload?name=old%20song.mp3', {body: 'keep me'});
  const res = await request('POST', '/api/delete', {body: JSON.stringify({file: 'old song.mp3'})});
  assert.equal(res.status, 200);
  assert.ok(!fs.existsSync(path.join(media, 'old song.mp3')));
  const [moved] = fs.readdirSync(trash);
  assert.equal(fs.readFileSync(path.join(trash, moved), 'utf8'), 'keep me');
  if (linux) {
    const info = fs.readFileSync(path.join(home, 'data', 'Trash', 'info', `${moved}.trashinfo`), 'utf8');
    assert.match(info, /^\[Trash Info\]\nPath=.*old%20song\.mp3\nDeletionDate=/);
  }
});
