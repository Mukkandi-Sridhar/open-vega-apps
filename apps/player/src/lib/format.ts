export function formatTime(seconds: number | undefined): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds as number) ? (seconds as number) : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

export function formatSize(bytes: number): string {
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(2)} GB`;
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Seek step that grows the longer an arrow is held: 10s, then 20s, then 30s, 60s. */
export function seekStep(repeats: number): number {
  if (repeats < 3) return 10;
  if (repeats < 8) return 20;
  if (repeats < 15) return 30;
  return 60;
}
