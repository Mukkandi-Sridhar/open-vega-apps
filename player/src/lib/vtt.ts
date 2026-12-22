// Subtitles are drawn by this app (the stick's player doesn't draw added
// subtitle tracks), so we parse WebVTT / SRT here.

export interface Cue {
  start: number;
  end: number;
  text: string;
}

function toSeconds(stamp: string): number {
  const parts = stamp.trim().replace(',', '.').split(':');
  let s = 0;
  for (const p of parts) s = s * 60 + Number(p);
  return Number.isFinite(s) ? s : 0;
}

/** Parses WebVTT or SRT text into cues sorted by start time. */
export function parseSubtitles(raw: string): Cue[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = text.split(/\n{2,}/);
  const cues: Cue[] = [];
  const timing =
    /((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
  for (const block of blocks) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => timing.test(l));
    if (idx < 0) continue;
    const m = timing.exec(lines[idx])!;
    const body = lines
      .slice(idx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '') // <i>, <b>, <c.color> ...
      .replace(/\{\\[^}]*\}/g, '') // {\an8} style tags
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .trim();
    if (body) cues.push({start: toSeconds(m[1]), end: toSeconds(m[2]), text: body});
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** Text to show at time `t` (seconds), joined if cues overlap. */
export function cueAt(cues: Cue[], t: number): string {
  if (!cues.length) return '';
  // Binary search for the last cue starting at or before t.
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (cues[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const out: string[] = [];
  for (let i = found; i >= 0 && i > found - 5; i--) {
    if (cues[i].start <= t && t < cues[i].end) out.unshift(cues[i].text);
  }
  return out.join('\n');
}
