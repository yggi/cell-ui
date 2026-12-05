// Adapted from yggi/quintenzirkel src/4-ink/wave.js `triggerAt` @ 5166260: a rising crossing found only once the
// signal has gone properly below the level first (the arm's hysteresis, so noise about the level never fires),
// then placed between the two samples that straddle it. There it scans a synthesised sum; here a buffer.

export interface TriggerOptions {
  /** The level crossed, in the samples' units; `'auto'`, the window's mean, so a DC offset is no part of it. */
  level?: number | 'auto';
  /** Which way the crossing goes: `'rising'` by default. */
  slope?: 'rising' | 'falling';
  /** How far past the level the signal must go first, against the slope, to arm: 0.04 by default. */
  hysteresis?: number;
  /** Where to start looking, a sample index: 0 by default. */
  from?: number;
  /** Where to stop, exclusive: the buffer's end by default. */
  to?: number;
}

/**
 * The first crossing of `samples` after it armed, as a fractional sample index; −1 when nothing crosses (silence,
 * a flat line, a signal that never arms).
 */
export function triggerAt(samples: ArrayLike<number>, options: TriggerOptions = {}): number {
  const from = Math.max(0, Math.floor(options.from ?? 0));
  const to = Math.min(samples.length, Math.ceil(options.to ?? samples.length));
  const sign = options.slope === 'falling' ? -1 : 1;
  const hysteresis = options.hysteresis ?? 0.04;
  let level = options.level ?? 0;
  if (level === 'auto') {
    let sum = 0;
    for (let i = from; i < to; i++) sum += samples[i]!;
    level = to > from ? sum / (to - from) : 0;
  }
  let armed = false;
  let prev = 0;
  for (let i = from; i < to; i++) {
    const s = sign * (samples[i]! - level);
    if (s < -hysteresis) armed = true;
    else if (armed && i > from && s >= 0 && prev < 0) return i - 1 + prev / (prev - s);
    prev = s;
  }
  return -1;
}
