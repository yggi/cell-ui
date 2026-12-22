// An axis cut into zones by its edges (decision 022): where a hand or a key may put one, between its neighbours, on the
// places the app allows where it names them (`stops`: the keys of a keyboard). Shares of the axis, 0 … 1. Pure.
import { stepValue } from './keys';

/** A zone: what it is called, and its own colour in place of the accent. */
export interface Zone {
  readonly name: string;
  readonly tint?: string | undefined;
}

export interface EdgeRoom {
  /** The narrowest a zone gets, a share of the axis; with `stops`, a zone holds one of them at least. */
  readonly least?: number | undefined;
  /** The places an edge may stand, ascending; none, anywhere. */
  readonly stops?: readonly number[] | undefined;
}

const LEAST = 0.02;
/** Two shares this near are one place. */
const SAME = 1e-6;

/** The places edge `i` may stand, its neighbours where they are: a range, or the stops in it. */
function roomOf(edges: readonly number[], i: number, { least = LEAST, stops }: EdgeRoom): { lo: number; hi: number; stops?: number[] } {
  const under = edges[i - 1] ?? 0;
  const over = edges[i + 1] ?? 1;
  if (stops) {
    const within = stops.filter((s) => s > under + SAME && s < over - SAME);
    return { lo: within[0] ?? edges[i]!, hi: within.at(-1) ?? edges[i]!, stops: within };
  }
  const lo = under + least;
  const hi = over - least;
  // (neighbours closer than two zones' least: it stays)
  return lo > hi ? { lo: edges[i]!, hi: edges[i]! } : { lo, hi };
}

/** Where edge `i` stands when it is put at `x`: within its neighbours, on the nearest stop. */
export function edgeAt(edges: readonly number[], i: number, x: number, room: EdgeRoom = {}): number {
  const { lo, hi, stops } = roomOf(edges, i, room);
  if (stops) return stops.reduce((best, s) => (Math.abs(s - x) < Math.abs(best - x) ? s : best), stops[0] ?? edges[i]!);
  return Math.max(lo, Math.min(hi, x));
}

/** Where a key takes edge `i`, or undefined: an arrow a step or the next stop, a page a coarse step, Home and End as far as it goes. */
export function edgeKey(edges: readonly number[], i: number, key: string, room: EdgeRoom = {}): number | undefined {
  const from = edges[i]!;
  const to = stepValue(key, from);
  if (to === undefined) return undefined;
  const at = edgeAt(edges, i, to, room);
  const { stops } = roomOf(edges, i, room);
  if (!stops || key === 'Home' || key === 'End') return at;
  // (always a stop on, however close or far the stops are)
  if (key.startsWith('Arrow') || Math.abs(at - from) < SAME) {
    const up = to > from || (to === from && from >= 1);
    return (up ? stops.find((s) => s > from + SAME) : stops.filter((s) => s < from - SAME).at(-1)) ?? from;
  }
  return at;
}
