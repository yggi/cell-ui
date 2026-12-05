// rms, peak and dB adapted from yggi/jambot packages/spectrum/src/level.ts @ cd60e46; `Ballistics` is new: a
// meter's attack and release, its peak hold and fall, and its clip count, with time handed in, never read.

/** A frame's loudness. */
export interface Level {
  rms: number;
  /** The largest absolute sample. */
  peak: number;
  /** 20 · log10(rms): 0 for a full-scale square, −Infinity for silence. */
  db: number;
}

/** The root mean square of a signal, 0 for none. */
export function rms(signal: ArrayLike<number>): number {
  if (signal.length === 0) return 0;
  let squares = 0;
  for (let i = 0; i < signal.length; i++) squares += signal[i]! * signal[i]!;
  return Math.sqrt(squares / signal.length);
}

export function levelOf(signal: ArrayLike<number>, gain = 1): Level {
  let peak = 0;
  let squares = 0;
  for (let i = 0; i < signal.length; i++) {
    const v = signal[i]! * gain;
    peak = Math.max(peak, Math.abs(v));
    squares += v * v;
  }
  const r = signal.length ? Math.sqrt(squares / signal.length) : 0;
  return { rms: r, peak, db: dbOf(r) };
}

/** An amplitude in dB below full scale, −Infinity for 0. */
export const dbOf = (amplitude: number): number => (amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity);

/** A level in dB as an amplitude: the gain a setting in dB multiplies by. */
export const amplitudeOf = (db: number): number => 10 ** (db / 20);

/** A sample at or over this is counted as a clip. */
export const CLIP = 0.999;

export interface BallisticsOptions {
  /** How fast the meter rises toward a louder level, ms to 1 − 1/e of the step: 10 by default. */
  attackMs?: number;
  /** How fast it falls toward a quieter one: 300 by default. */
  releaseMs?: number;
  /** How long a peak is held before it falls: 1500 by default. */
  holdMs?: number;
  /** How fast a held peak then falls, dB a second: 20 by default. */
  fallDbPerS?: number;
  /** The quietest the meter shows, dB: −90 by default. */
  floorDb?: number;
}

/** What a meter shows, in dB, after `Ballistics.step`. */
export interface Metered {
  /** The rms through attack and release. */
  db: number;
  /** The frame's peak, unsmoothed. */
  peakDb: number;
  /** The held peak. */
  holdDb: number;
  /** Samples at or over `CLIP` since the last reset. */
  clips: number;
}

/** A meter's ballistics over frames, time passed in ms: nothing read from a clock. */
export class Ballistics {
  private readonly o: Required<BallisticsOptions>;
  private sinceHold = 0;
  readonly state: Metered;

  constructor(options: BallisticsOptions = {}) {
    this.o = { attackMs: 10, releaseMs: 300, holdMs: 1500, fallDbPerS: 20, floorDb: -90, ...options };
    this.state = { db: this.o.floorDb, peakDb: this.o.floorDb, holdDb: this.o.floorDb, clips: 0 };
  }

  /** Read a frame, `dtMs` after the last, at `gain` (the post-gain level is what a meter shows). */
  step(frame: ArrayLike<number>, dtMs: number, gain = 1): Metered {
    const { o, state } = this;
    let peak = 0;
    let squares = 0;
    for (let i = 0; i < frame.length; i++) {
      const v = Math.abs(frame[i]! * gain);
      if (v > peak) peak = v;
      if (v >= CLIP) state.clips++;
      squares += v * v;
    }
    const target = Math.max(o.floorDb, dbOf(frame.length ? Math.sqrt(squares / frame.length) : 0));
    const tau = target > state.db ? o.attackMs : o.releaseMs;
    state.db = target + (state.db - target) * Math.exp(-Math.max(0, dtMs) / tau);
    state.peakDb = Math.max(o.floorDb, dbOf(peak));
    this.sinceHold += dtMs;
    if (state.peakDb >= state.holdDb) {
      state.holdDb = state.peakDb;
      this.sinceHold = 0;
    } else if (this.sinceHold > o.holdMs) {
      const falling = Math.min(dtMs, this.sinceHold - o.holdMs);
      state.holdDb = Math.max(state.peakDb, state.holdDb - (o.fallDbPerS * falling) / 1000);
    }
    return state;
  }

  /** Forget the held peak and the clips. */
  reset(): void {
    this.state.holdDb = this.o.floorDb;
    this.state.clips = 0;
    this.sinceHold = 0;
  }
}
