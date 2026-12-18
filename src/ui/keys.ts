// Lifted from yggi/cell-universe src/ui/keys.ts @ e55a156.
// The keys the ui layer's controls share (cell-universe decision 107): moving along a row of choices, and nudging a mark.

/** Where a key moves a choice among `n`: the arrows one on (around the ends where `wrap`), Home and End to the ends. */
export function stepIndex(key: string, at: number, n: number, { wrap = true, axis = 'x' }: { wrap?: boolean; axis?: 'x' | 'y' | 'both' } = {}): number | undefined {
  if (n <= 0) return undefined;
  const back = axis === 'y' ? ['ArrowUp'] : axis === 'both' ? ['ArrowLeft', 'ArrowUp'] : ['ArrowLeft'];
  const on = axis === 'y' ? ['ArrowDown'] : axis === 'both' ? ['ArrowRight', 'ArrowDown'] : ['ArrowRight'];
  const to = back.includes(key) ? at - 1 : on.includes(key) ? at + 1 : key === 'Home' ? 0 : key === 'End' ? n - 1 : undefined;
  if (to === undefined) return undefined;
  return wrap ? (to + n) % n : Math.min(n - 1, Math.max(0, to));
}

/** What a key does to a focused mark: moves it a little or (with Shift) more, or takes it away. */
export function nudgeOf(e: KeyboardEvent): { by: -1 | 1; big: boolean } | 'remove' | undefined {
  if (e.key === 'Delete' || e.key === 'Backspace') return 'remove';
  const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : undefined;
  return by === undefined ? undefined : { by, big: e.shiftKey };
}

/** A step of a value 0 … 1, as MIDI's 127 make it, and a coarse one (decision 010). */
export const STEP = 1 / 127;
export const COARSE = 16 / 127;

/**
 * Where a key takes a slider's value, 0 … 1, or undefined: the arrows a step (up and right more), Page Up and Down a
 * coarse one, Home and End its ends. Lifted from yggi/webmidi src/ui/panels/drag.ts @ a5fb8d5 (`stepKey`).
 */
export function stepValue(key: string, value: number): number | undefined {
  const by = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, PageUp: COARSE, PageDown: -COARSE }[key];
  if (by !== undefined) return Math.max(0, Math.min(1, value + by));
  return key === 'Home' ? 0 : key === 'End' ? 1 : undefined;
}
