export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Which on-screen button (if any) the pointer tip is over.
export const hitTest = (
  rects: Record<string, Rect>,
  point: Point,
): string | null => {
  for (const [id, r] of Object.entries(rects)) {
    if (
      point.x >= r.x &&
      point.x <= r.x + r.width &&
      point.y >= r.y &&
      point.y <= r.y + r.height
    ) {
      return id;
    }
  }
  return null;
};

// A quick tap nudges the pointer this far, for precise aiming.
export const TAP_STEP = 10;
// Holding a direction longer than this starts the smooth glide.
export const HOLD_DELAY_MS = 140;
// Glide speed in px per second: starts gentle, speeds up while held.
export const START_SPEED = 260;
export const MAX_SPEED = 1100;
const ACCELERATION = 1100; // px/s gained per second of holding
// Page scroll speed when the pointer is pushed against an edge.
export const EDGE_SCROLL_SPEED = 900;
// Keep the pointer tip this far inside the edges so it stays visible.
const MARGIN = 2;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const unit = (directions: Direction[]): Point => ({
  x:
    (directions.includes('right') ? 1 : 0) -
    (directions.includes('left') ? 1 : 0),
  y:
    (directions.includes('down') ? 1 : 0) - (directions.includes('up') ? 1 : 0),
});

export const speedFor = (heldMs: number): number =>
  Math.min(
    MAX_SPEED,
    START_SPEED + (ACCELERATION * Math.max(0, heldMs - HOLD_DELAY_MS)) / 1000,
  );

// Moves the pointer by `distance` toward the held directions. Any part of
// the move that would leave the page becomes page scrolling instead.
export const glide = (
  pos: Point,
  directions: Direction[],
  distance: number,
  bounds: Size,
): {pos: Point; scroll: Point} => {
  const dir = unit(directions);
  if (dir.x === 0 && dir.y === 0) {
    return {pos, scroll: {x: 0, y: 0}};
  }
  // Same speed diagonally as straight.
  const scale = dir.x !== 0 && dir.y !== 0 ? Math.SQRT1_2 : 1;
  const maxX = Math.max(MARGIN, bounds.width - MARGIN);
  const maxY = Math.max(MARGIN, bounds.height - MARGIN);
  const wantX = pos.x + dir.x * distance * scale;
  const wantY = pos.y + dir.y * distance * scale;
  const next = {x: clamp(wantX, MARGIN, maxX), y: clamp(wantY, MARGIN, maxY)};
  return {pos: next, scroll: {x: wantX - next.x, y: wantY - next.y}};
};

// Moving toward the top/bottom of the page within this many px starts
// scrolling, so the pointer does not have to be pushed hard into the edge.
export const SCROLL_ZONE = 48;

// One animation frame of a held glide. `page` is the vertical range of
// the web page on screen (below the toolbar), used for the scroll zones.
export const glideFrame = (
  pos: Point,
  directions: Direction[],
  frameMs: number,
  heldMs: number,
  bounds: Size,
  page: {top: number; bottom: number} = {top: 0, bottom: bounds.height},
): {pos: Point; scroll: Point} => {
  const seconds = Math.min(frameMs, 50) / 1000; // ignore long frame gaps
  const result = glide(pos, directions, speedFor(heldMs) * seconds, bounds);
  const step = EDGE_SCROLL_SPEED * seconds;
  // At an edge, scroll at a steady comfortable speed.
  const edge = (value: number) => (value === 0 ? 0 : Math.sign(value) * step);
  let scrollY = edge(result.scroll.y);
  const goingDown = directions.includes('down') && !directions.includes('up');
  const goingUp = directions.includes('up') && !directions.includes('down');
  const y = result.pos.y;
  if (scrollY === 0 && goingDown && y >= page.bottom - SCROLL_ZONE) {
    scrollY = step;
  }
  if (scrollY === 0 && goingUp && y >= page.top && y <= page.top + SCROLL_ZONE) {
    scrollY = -step;
  }
  return {pos: result.pos, scroll: {x: edge(result.scroll.x), y: scrollY}};
};
