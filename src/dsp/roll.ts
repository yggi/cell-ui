// A roll's layout (yggi/cell-ui#56): rows placed as keys are placed, a time axis running either way, and each note a
// box in it, as Keys and Pads share one surface. `Roll` draws through it across (time to the right, the keys beside)
// and down (time falling onto the keys under it: Jambot's Melody), its rows a keyboard's own places (`keysAcross`,
// `keysDown`) or lanes (Jambot's band: the pitches over a strip of drum rows); a tap maps back through it. Pure.

/** A row: its note (or an app's lane id), and where it lies along the rows' side, in fractions from its start (the top across, the left down). */
export interface RowPlace {
  readonly row: number;
  readonly at: number;
  readonly size: number;
  /** A black key's: its band shaded. */
  readonly black?: boolean;
}

/** A keyboard's places (`KeyPlace`, in percent) as rows: so a falling roll's columns lie over its keys, a scale's wider keys too. */
export const rowsOfKeys = (keys: readonly { readonly note: number; readonly at: number; readonly size: number; readonly black?: boolean }[]): RowPlace[] =>
  keys.map((k) => ({ row: k.note, at: k.at / 100, size: k.size / 100, ...(k.black ? { black: true } : {}) }));

/** Rows one under another (across) or side by side (down), each the same size, the first at the start. */
export const evenRows = (rows: readonly number[]): RowPlace[] => rows.map((row, i) => ({ row, at: i / rows.length, size: 1 / rows.length }));

/**
 * Lanes, one after another along the rows' side, each taking its `share` of it (the shares need not add to 1: they are
 * weighed against each other) and its rows equal within it, the first row at the lane's start: Jambot's band, the
 * pitches over a strip of three drum rows.
 */
export function laneRows(lanes: readonly { readonly rows: readonly number[]; readonly share: number }[]): RowPlace[] {
  const total = lanes.reduce((s, l) => s + Math.max(0, l.share), 0) || 1;
  const out: RowPlace[] = [];
  let at = 0;
  for (const lane of lanes) {
    const size = Math.max(0, lane.share) / total;
    const n = lane.rows.length;
    lane.rows.forEach((row, i) => out.push({ row, at: at + (i * size) / n, size: size / n }));
    at += size;
  }
  return out;
}

/** Which way time runs: `across`, left to right, the rows down the side; `down`, falling from the top onto the rows across the foot. */
export type RollDirection = 'across' | 'down';

/** A roll's layout: its rows, the time shown, and which way it runs. */
export interface RollLayout {
  readonly direction: RollDirection;
  /** The seconds shown: across, the left edge then the right; down, the foot then the top (the latest falls from the top). */
  readonly view: readonly [number, number];
  readonly rows: ReadonlyMap<number, RowPlace>;
  /**
   * Where a note beyond the pitch rows is drawn, if anywhere: a band `size` wide (a fraction of the side) at the end of
   * the side the highest pitch row lies towards for a note above them, at the other end for one below. Pitch rows are
   * those of MIDI notes, 0 to 127; lanes numbered past them (drums) are none of them.
   */
  readonly edges?: { readonly low: number; readonly high: number; readonly size: number; readonly highAtEnd: boolean };
}

/** The width of the edge band a note beyond the rows is drawn in, as Jambot's roll draws it (`rollView.ts`'s `EDGE`). */
export const EDGE = 0.025;

/** A roll's layout; given `edge`, a note beyond the pitch rows is drawn at the side's edge in a band that wide. */
export function rollLayout(direction: RollDirection, view: readonly [number, number], rows: readonly RowPlace[], edge?: number): RollLayout {
  const layout = { direction, view, rows: new Map(rows.map((r) => [r.row, r])) };
  const pitches = rows.filter((r) => r.row >= 0 && r.row <= 127);
  if (edge === undefined || edge <= 0 || !pitches.length) return layout;
  let low = pitches[0]!;
  let high = pitches[0]!;
  for (const r of pitches) ((low = r.row < low.row ? r : low), (high = r.row > high.row ? r : high));
  return { ...layout, edges: { low: low.row, high: high.row, size: edge, highAtEnd: high.at > low.at } };
}

/** Which way a pitch lies beyond a layout's pitch rows, `above` or `below`; none within them, or with no edges. */
export function beyond(l: RollLayout, pitch: number): 'above' | 'below' | undefined {
  const e = l.edges;
  if (!e || pitch < 0 || pitch > 127) return undefined;
  return pitch > e.high ? 'above' : pitch < e.low ? 'below' : undefined;
}

/** The place a note is drawn on: its row's, or the edge band it lies beyond; none for a note between rows (a key a scale leaves out). */
function placeOf(l: RollLayout, pitch: number): { at: number; size: number } | undefined {
  const row = l.rows.get(Math.round(pitch));
  if (row) return row;
  const way = beyond(l, pitch);
  if (!way) return undefined;
  const e = l.edges!;
  return { at: (way === 'above') === e.highAtEnd ? 1 - e.size : 0, size: e.size };
}

/** A box in pixels. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** How far along the time side a time lies, 0 at the view's start and 1 at its end. */
const along = (l: RollLayout, t: number) => (t - l.view[0]) / (l.view[1] - l.view[0] || 1);

/** The pixel of a time on a box `w` × `h`: across an x, down a y (the view's end at the top). */
export function timeAt(l: RollLayout, t: number, w: number, h: number): number {
  return l.direction === 'across' ? along(l, t) * w : (1 - along(l, t)) * h;
}

/**
 * A note's box on a box `w` × `h` (pixels), inset by `gap` on its row's sides so neighbours stay apart, and cut to the
 * view; none when its row isn't placed (unless the layout has edges and it lies beyond them) or it lies outside the view.
 */
export function noteRect(l: RollLayout, n: { readonly start: number; readonly end: number; readonly pitch: number }, w: number, h: number, gap = 0): Rect | undefined {
  const r = placeOf(l, n.pitch);
  if (!r) return undefined;
  const [v0, v1] = l.view;
  const t0 = Math.max(n.start, Math.min(v0, v1));
  const t1 = Math.min(n.end, Math.max(v0, v1));
  if (t1 < t0) return undefined;
  const side = l.direction === 'across' ? h : w;
  const a = r.at * side + gap / 2;
  const s = Math.max(0, r.size * side - gap);
  if (l.direction === 'across') {
    const x0 = timeAt(l, t0, w, h);
    const x1 = timeAt(l, t1, w, h);
    return { x: x0, y: a, w: Math.max(0, x1 - x0), h: s };
  }
  const y1 = timeAt(l, t0, w, h);
  const y0 = timeAt(l, t1, w, h);
  return { x: a, y: y0, w: s, h: Math.max(0, y1 - y0) };
}

/** What lies under a point of a box `w` × `h`: its time, and the row whose place holds it (the last placed, a black key over a white), or none. */
export function rollAt(l: RollLayout, x: number, y: number, w: number, h: number): { time: number; row: number | undefined } {
  const across = l.direction === 'across';
  const f = across ? x / (w || 1) : 1 - y / (h || 1);
  const time = l.view[0] + f * (l.view[1] - l.view[0]);
  const p = across ? y / (h || 1) : x / (w || 1);
  let row: number | undefined;
  for (const r of l.rows.values()) if (p >= r.at && p < r.at + r.size) row = r.row;
  return { time, row };
}

/** A note's mark: a block (the default), a pill, a chevron pointing the way time runs, or a square (a drum's hit, its side the row's). */
export type MarkShape = 'block' | 'pill' | 'chevron' | 'square' | 'dot';

/** The smallest side, px, a shape keeps its shape at: below it every mark is a block (a glyph's roll, 48 px). */
export const SHAPE_MIN = 4;

/**
 * A mark's outline as points in pixels, for a shape drawn with straight sides (a block, a chevron, a square) in a box,
 * time running `across` (to the right) or `down` (a falling note's tip at its foot, where it meets the keys). A pill's
 * round ends are the renderer's (arcs); a square is the row's side, at the note's start, and a dot the circle in that square
 * (`dotIn`), its points the square's.
 */
export function markPoints(shape: MarkShape, r: Rect, direction: RollDirection): number[] {
  const { x, y, w, h } = r;
  const block = [x, y, x + w, y, x + w, y + h, x, y + h];
  if (Math.min(w, h) < SHAPE_MIN) return block;
  if (shape === 'square' || shape === 'dot') {
    const s = direction === 'across' ? Math.min(h, w) : Math.min(w, h);
    return direction === 'across' ? [x, y, x + s, y, x + s, y + s, x, y + s] : [x, y + h - s, x + s, y + h - s, x + s, y + h, x, y + h];
  }
  if (shape !== 'chevron') return block;
  if (direction === 'across') {
    const tip = Math.min(h * 0.7, w * 0.5);
    return [x, y, x + w - tip, y, x + w, y + h / 2, x + w - tip, y + h, x, y + h, x + tip * 0.45, y + h / 2];
  }
  const tip = Math.min(w * 0.7, h * 0.5);
  return [x, y, x + w / 2, y + tip * 0.45, x + w, y, x + w, y + h - tip, x + w / 2, y + h, x, y + h - tip];
}

/** A dot's circle: in the square at the note's start, a little inside it (Jambot's band hits on its step grid). */
export function dotIn(r: Rect, direction: RollDirection): { x: number; y: number; radius: number } {
  const s = Math.min(r.w, r.h);
  return direction === 'across' ? { x: r.x + s / 2, y: r.y + s / 2, radius: s * 0.38 } : { x: r.x + s / 2, y: r.y + r.h - s / 2, radius: s * 0.38 };
}
