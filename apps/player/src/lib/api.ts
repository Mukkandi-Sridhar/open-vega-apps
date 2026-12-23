// Talks to "Send to TV", the small server on your computer that receives files
// from the phone and streams them to the TV.

export const DEFAULT_PORT = 8090;
// No address yet: the app asks for it (or finds it) the first time it opens.
export const DEFAULT_SERVER = '';
export const BOOST_LEVELS = [100, 150, 200, 300] as const;
export type BoostLevel = (typeof BOOST_LEVELS)[number];

export interface BoostState {
  state: 'queued' | 'running' | 'done' | 'error';
  progress?: number;
  url?: string;
  error?: string;
}

export interface MediaItem {
  id: string;
  name: string;
  file: string;
  kind: 'video' | 'audio';
  size: number;
  added: number;
  url: string;
  thumb: string | null;
  subtitle: string | null;
  boosts: Partial<Record<string, BoostState>>;
  duration?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioTracks?: {index: number; codec: string; channels: number; language: string; title: string}[];
}

/** Makes "10.0.0.5", "10.0.0.5:8090" or "http://10.0.0.5:8090/" all into a base URL. */
export function normalizeServer(input: string): string {
  let s = input.trim().replace(/\/+$/, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  const hostPart = s.replace(/^https?:\/\//i, '');
  if (!/:\d+$/.test(hostPart)) s = `${s}:${DEFAULT_PORT}`;
  return s;
}

/** Just the IPv4 address in a server URL, or ''. */
export function hostOf(server: string): string {
  const m = /^https?:\/\/(\d{1,3}(?:\.\d{1,3}){3})/.exec(server);
  return m ? m[1] : '';
}

export const absolute = (server: string, path: string | null | undefined) =>
  !path ? '' : /^https?:/i.test(path) ? path : `${server}${path}`;

async function fetchWithTimeout(url: string, init: Parameters<typeof fetch>[1] = {}, ms = 6000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      reject(new Error('timeout'));
    }, ms);
  });
  try {
    return await Promise.race([
      fetch(url, {...init, signal: controller?.signal as never}),
      timeout,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function ping(server: string, ms = 2500): Promise<{name: string} | null> {
  try {
    const r = await fetchWithTimeout(`${server}/api/ping`, {}, ms);
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.app === 'send-to-tv' ? {name: String(j.name || 'Computer')} : null;
  } catch {
    return null;
  }
}

export async function list(server: string): Promise<MediaItem[]> {
  const r = await fetchWithTimeout(`${server}/api/list`, {}, 15000);
  if (!r.ok) throw new Error(`Server answered ${r.status}`);
  const j = await r.json();
  return Array.isArray(j.items) ? (j.items as MediaItem[]) : [];
}

async function post(server: string, path: string, body: unknown) {
  const r = await fetchWithTimeout(
    `${server}${path}`,
    {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)},
    10000,
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server answered ${r.status}`);
  return j;
}

export const requestBoost = (server: string, file: string, level: number) =>
  post(server, '/api/boost', {file, level}) as Promise<BoostState>;

export const removeItem = (server: string, file: string) => post(server, '/api/delete', {file});

export async function fetchText(url: string): Promise<string> {
  const r = await fetchWithTimeout(url, {}, 10000);
  if (!r.ok) throw new Error(`Server answered ${r.status}`);
  return r.text();
}

/**
 * Looks for the computer on the same network as `nearHost` (checks x.y.z.1–254),
 * in small batches so the stick isn't flooded. Returns the first match.
 */
export async function scanForServer(
  nearHost: string,
  onProgress?: (done: number, total: number) => void,
  shouldStop?: () => boolean,
): Promise<string | null> {
  const prefixes = new Set<string>();
  const m = /^(\d+\.\d+\.\d+)\.\d+$/.exec(nearHost);
  if (m) prefixes.add(m[1]);
  ['192.168.1', '192.168.0', '192.168.29', '192.168.31', '10.0.0'].forEach((p) => prefixes.add(p));
  const candidates: string[] = [];
  for (const p of prefixes) {
    for (let i = 1; i < 255; i++) candidates.push(`http://${p}.${i}:${DEFAULT_PORT}`);
  }
  const batch = 40;
  for (let i = 0; i < candidates.length; i += batch) {
    if (shouldStop?.()) return null;
    const slice = candidates.slice(i, i + batch);
    const results = await Promise.all(slice.map((c) => ping(c, 1200).then((ok) => (ok ? c : null))));
    onProgress?.(Math.min(i + batch, candidates.length), candidates.length);
    const found = results.find(Boolean);
    if (found) return found;
  }
  return null;
}

/** Picks the URL to play for a boost level, if that version is ready. */
export function urlForLevel(server: string, item: MediaItem, level: number): string | null {
  if (level === 100) return absolute(server, item.url);
  const b = item.boosts[String(level)];
  return b && b.state === 'done' && b.url ? absolute(server, b.url) : null;
}
