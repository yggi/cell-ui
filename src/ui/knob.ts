// A knob that centres and a knob that chooses (decision 023): where a hand or a key takes it, pure.
import { stepValue } from './keys';

/** How a knob's travel is cut: a centre it rests at and is drawn from (a pan's), and a number of stops it moves between. */
export interface KnobShape {
  /** The share it is drawn from and sticks at while dragged near it (a pan's 0.5). */
  readonly centre?: number | undefined;
  /** How many places it takes, evenly over its travel (a choice's); none, any. */
  readonly stops?: number | undefined;
}

/** How near the centre (a share) a drag sticks to it: a notch felt under the hand. */
export const DETENT = 0.035;

/** Where a knob stands as moved to `x`: in 0 … 1, on its nearest stop, at its centre where a drag (`held`) is near it. */
export function knobAt(x: number, { centre, stops }: KnobShape = {}, held = false): number {
  const v = Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
  if (stops !== undefined && stops >= 2) return Math.round(v * (stops - 1)) / (stops - 1);
  if (held && centre !== undefined && Math.abs(v - centre) < DETENT) return centre;
  return v;
}

/** Where a key takes a knob: a stop at a time where it has stops, else as a slider's (`stepValue`). */
export function knobKey(key: string, value: number, shape: KnobShape = {}): number | undefined {
  const { stops } = shape;
  if (stops === undefined || stops < 2) return stepValue(key, value);
  const at = Math.round(value * (stops - 1));
  const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 1, PageDown: -1 }[key];
  const to = by !== undefined ? at + by : key === 'Home' ? 0 : key === 'End' ? stops - 1 : undefined;
  return to === undefined ? undefined : Math.max(0, Math.min(stops - 1, to)) / (stops - 1);
}

/** The arc a knob draws, as shares of its travel: from its centre (0 where it has none) to where it stands. */
export function knobArc(value: number, centre = 0): { readonly from: number; readonly length: number } {
  return { from: Math.min(value, centre), length: Math.abs(value - centre) };
}
