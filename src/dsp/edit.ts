// What an edit layer over a view does to its values (decision 005), pure: a pointer's place along an axis read back
// as a value, a handle moved by a key, a region's edge moved, a marker moved, placed or removed. Every value is in
// the axis's own unit; a step is a fraction of the view, so a key moves a handle as far on a log axis as a linear one.

import { fraction, valueAt, type Placed } from './axis';

/** A key's step, a fraction of the view: an arrow's, and Shift with an arrow's. */
export const STEP = { small: 0.01, large: 0.1 } as const;

/** The value under a pointer `px` CSS pixels along a box `width` wide, clamped to the view. */
export function valueAtPixel(p: Placed, px: number, width: number): number {
  return valueAt(p, Math.min(1, Math.max(0, width > 0 ? px / width : 0)));
}

/** Where a value lies, CSS pixels along a box `width` wide. */
export function pixelOf(p: Placed, v: number, width: number): number {
  return fraction(p, v) * width;
}

/** A value moved by `by`, a fraction of the view (negative is back). */
export function stepped(p: Placed, v: number, by: number): number {
  return valueAt(p, fraction(p, v) + by);
}

/** The key's move, a fraction of the view, or none for a key a handle ignores. */
export function keyStep(key: string, shift: boolean): number | undefined {
  const by = shift ? STEP.large : STEP.small;
  return { ArrowLeft: -by, ArrowDown: -by, ArrowRight: by, ArrowUp: by }[key];
}

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

/** A region with one edge moved to `v`: the edge stops at the other, and both stay within `bounds`. */
export function edgeMoved(region: readonly [number, number], edge: 0 | 1, v: number, bounds: readonly [number, number] = [-Infinity, Infinity]): [number, number] {
  const [from, to] = region;
  return edge === 0 ? [clamp(Math.min(v, to), bounds), to] : [from, clamp(Math.max(v, from), bounds)];
}

/** Markers with the `i`th moved to `v` within `bounds`, sorted, and where the moved one now is (focus follows it). */
export function markerMoved(at: readonly number[], i: number, v: number, bounds: readonly [number, number] = [-Infinity, Infinity]): { at: number[]; index: number } {
  const moved = at.map((m, k) => [k === i ? clamp(v, bounds) : m, k] as const).sort((a, b) => a[0] - b[0]);
  return { at: moved.map(([m]) => m), index: moved.findIndex(([, k]) => k === i) };
}

/** Markers with one placed at `v`, sorted; none when `v` falls outside `bounds` (their ends excluded). */
export function markerPlaced(at: readonly number[], v: number, bounds: readonly [number, number] = [-Infinity, Infinity]): number[] | undefined {
  if (!(v > bounds[0] && v < bounds[1])) return undefined;
  return [...at, v].sort((a, b) => a - b);
}

/** Markers without the `i`th. */
export function markerRemoved(at: readonly number[], i: number): number[] {
  return at.filter((_, k) => k !== i);
}
