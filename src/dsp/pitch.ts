// Lifted from yggi/jambot packages/spectrum/src/pitch.ts and adaptive.ts @ cd60e46, as one module.
/**
 * The pitch of a frame of samples, by two estimators over the same
 * autocorrelation: McLeod's (`mpm`, the normalised square difference) and
 * YIN's (`yin`, the cumulative mean normalised difference). A time-domain
 * estimate reads the period of the whole sound, so a missing fundamental or a
 * strong second partial does not move it, where the loudest peak of the
 * spectrum would.
 *
 * Measured on a frame of 4096 samples at 44.1 and 48 kHz, sines from E1 to C7:
 * McLeod's worst error is 0.001 cents below C3 and 0.11 at C6 and above, YIN's
 * 0.006 and 1.9. In noise 17 dB below the sound, a low note has the worst of
 * it, few periods in the frame to average over: McLeod's worst is 10 cents
 * below C3 and 1.5 above C6, YIN's 26 and 2.3. Neither gave a pitch in 200
 * frames of noise alone. So `estimatePitch` is McLeod's, and YIN stays as the
 * estimator it is measured against.
 */

import { autocorrelation, spectrumOf } from './fft';
import { rms } from './level';
import { findPeaks } from './peaks';

export interface PitchOptions {
  /** The lowest pitch looked for, in Hz. The frame must hold two of its periods. */
  minHz?: number;
  /** The highest pitch looked for, in Hz. */
  maxHz?: number;
  /** Below this clarity there is no pitch: the reading is left out. */
  minClarity?: number;
}

/** A pitch found in a frame. */
export interface PitchEstimate {
  hz: number;
  /** How periodic the frame is, from 0 to 1: 1 is a pure repeat. */
  clarity: number;
}

/** An estimator: a frame, its sample rate, and the range to look in. */
export type PitchEstimator = (samples: ArrayLike<number>, sampleRate: number, options?: PitchOptions) => PitchEstimate | undefined;

const DEFAULTS = { minHz: 30, maxHz: 4200, minClarity: 0.5 };

/**
 * The correlations both need: r and m, m[lag] being the energy of the two stretches r[lag] correlates.
 * They are taken of the frame less its mean, so a DC offset (a line input's, an interface's) is no part of
 * the energy: McLeod's otherwise finds no pitch once the offset is as large as the sound, and YIN's
 * difference is the same either way.
 */
function correlations(raw: ArrayLike<number>) {
  const n = raw.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += raw[i]!;
  const mean = n > 0 ? sum / n : 0;
  const samples = Float64Array.from({ length: n }, (_, i) => raw[i]! - mean);
  const r = autocorrelation(samples);
  const m = new Float64Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) energy += samples[i]! * samples[i]!;
  m[0] = 2 * energy;
  for (let lag = 1; lag < n; lag++) m[lag] = m[lag - 1]! - samples[lag - 1]! ** 2 - samples[n - lag]! ** 2;
  return { r, m };
}

/** The lags between the range's ends, as whole samples, inside a frame of `n`. */
function lagRange(n: number, sampleRate: number, minHz: number, maxHz: number) {
  return {
    minLag: Math.max(2, Math.floor(sampleRate / maxHz)),
    maxLag: Math.min(n - 2, Math.ceil(sampleRate / minHz)),
  };
}

/** The place and height of the top of a parabola through three points at −1, 0 and 1. */
function parabola(a: number, b: number, c: number): { offset: number; height: number } {
  const curve = a - 2 * b + c;
  if (curve === 0) return { offset: 0, height: b };
  const offset = (0.5 * (a - c)) / curve;
  return { offset, height: b - 0.25 * (a - c) * offset };
}

/**
 * McLeod's pitch method: the normalised square difference 2r/m is 1 at a
 * perfect repeat, and the first of its key maxima that comes near the highest
 * is the period.
 */
export const mpm: PitchEstimator = (samples, sampleRate, options = {}) => {
  const { minHz, maxHz, minClarity } = { ...DEFAULTS, ...options };
  const n = samples.length;
  const { r, m } = correlations(samples);
  if (!(m[0]! > 0)) return undefined;
  const { minLag, maxLag } = lagRange(n, sampleRate, minHz, maxHz);
  const nsdf = new Float64Array(n);
  for (let lag = 0; lag < n; lag++) nsdf[lag] = m[lag]! > 0 ? (2 * r[lag]!) / m[lag]! : 0;
  // The key maxima: the highest point of each stretch above zero, after the first one that starts at lag 0.
  const maxima: number[] = [];
  let lag = 1;
  while (lag < maxLag + 1 && nsdf[lag]! > 0) lag++;
  while (lag <= maxLag) {
    while (lag <= maxLag && nsdf[lag]! <= 0) lag++;
    let top = -1;
    while (lag <= maxLag + 1 && nsdf[lag]! > 0) {
      if (top < 0 || nsdf[lag]! > nsdf[top]!) top = lag;
      lag++;
    }
    if (top >= minLag && top <= maxLag) maxima.push(top);
  }
  if (maxima.length === 0) return undefined;
  const highest = Math.max(...maxima.map((t) => nsdf[t]!));
  const chosen = maxima.find((t) => nsdf[t]! >= 0.93 * highest)!;
  const { offset, height } = parabola(nsdf[chosen - 1]!, nsdf[chosen]!, nsdf[chosen + 1]!);
  const clarity = Math.min(1, height);
  if (clarity < minClarity) return undefined;
  return { hz: sampleRate / (chosen + offset), clarity };
};

/**
 * YIN: the difference function d(lag) = m − 2r, divided by its own running
 * mean so that it starts at 1 and dips towards 0 at a period; the first dip
 * below the threshold is the period, and if none goes that low, the deepest.
 */
export const yin: PitchEstimator = (samples, sampleRate, options = {}) => {
  const { minHz, maxHz, minClarity } = { ...DEFAULTS, ...options };
  const n = samples.length;
  const { r, m } = correlations(samples);
  if (!(m[0]! > 0)) return undefined;
  const { minLag, maxLag } = lagRange(n, sampleRate, minHz, maxHz);
  const normalised = new Float64Array(maxLag + 2);
  normalised[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    const d = m[lag]! - 2 * r[lag]!;
    running += d;
    normalised[lag] = running > 0 ? (d * lag) / running : 1;
  }
  const THRESHOLD = 0.1;
  let chosen = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (normalised[lag]! < THRESHOLD) {
      while (lag < maxLag && normalised[lag + 1]! < normalised[lag]!) lag++;
      chosen = lag;
      break;
    }
  }
  if (chosen < 0) {
    chosen = minLag;
    for (let lag = minLag; lag <= maxLag; lag++) if (normalised[lag]! < normalised[chosen]!) chosen = lag;
  }
  const { offset, height } = parabola(normalised[chosen - 1]!, normalised[chosen]!, normalised[chosen + 1]!);
  const clarity = Math.max(0, Math.min(1, 1 - height));
  if (clarity < minClarity) return undefined;
  return { hz: sampleRate / (chosen + offset), clarity };
};

/** The estimator to use: McLeod's, which is within 0.12 cents on a clean sine up to C7 where YIN's is off by nearly 2, and holds better in noise. */
export const estimatePitch: PitchEstimator = mpm;

/**
 * Pitch with a frame that fits the sound. A frame holds so many periods of
 * a note, and few of them leave a low note's pitch at the mercy of noise (see
 * `pitch.ts`), while a long frame is slow to follow a note that changes and
 * dear to compute. So the frame is chosen from what is heard: the short
 * frame's own spectrum says how low the lowest strong peak lies, and the
 * frame is the smallest that holds a number of periods of it. The pitch found
 * then corrects the choice once, since the lowest peak of a short frame is
 * smeared, and a missing fundamental is found from the partials that are
 * there.
 *
 * Measured (sine plus noise 17 dB down, 10 seeds a note, 48 kHz, the rms of
 * the error in cents): the error falls with the frame's length at every pitch,
 * so a low note, which holds few periods, is the one to give a long frame. A
 * fixed 4096 gives 3.7 (E1 to B1), 4.2 (C2 to B2), 3.0 and 1.8 and 0.8 cents
 * going up by octaves; 16 periods of the lowest peak, between 4096 and 16384,
 * gives 2.6, 2.4 and then the same as 4096 from G3 up, where it keeps the
 * short frame and answers as fast. A long frame follows a change slowly: the
 * lowest notes hear 340 ms of the past.
 */

export interface AdaptiveOptions extends PitchOptions {
  /** The shortest frame, a power of two: the frame for anything high. */
  minFrame?: number;
  /** The longest, a power of two: how long a note is listened to for, at most. */
  maxFrame?: number;
  /** Periods of the lowest peak a frame should hold. */
  periods?: number;
  /** An rms below this is silence, and not looked at. */
  silence?: number;
}

const ADAPTIVE = { minFrame: 4096, maxFrame: 16384, periods: 16, silence: 1e-4 };

/** The smallest power of two holding `periods` periods of `hz`, between the two limits. */
export function frameFor(hz: number, sampleRate: number, periods: number, minFrame: number, maxFrame: number): number {
  let frame = minFrame;
  while (frame < maxFrame && frame < (periods * sampleRate) / hz) frame *= 2;
  return frame;
}

/** The largest power of two that is at most `n`, 0 for nothing. */
function powerOfTwoBelow(n: number): number {
  if (n < 1) return 0;
  let power = 1;
  while (power * 2 <= n) power *= 2;
  return power;
}

/** What the adaptive estimator found, and the frame it found it in. */
export interface Adaptive {
  pitch: PitchEstimate | undefined;
  /** The length of the frame the pitch was read from, in samples. */
  frame: number;
}

/**
 * The pitch of the newest sound in `recent` (newest last), from a frame of
 * the length it needs. `recent` holds at least the shortest frame, and the
 * longest that may be used is the most of it that is a power of two.
 */
export function estimateAdaptive(recent: ArrayLike<number>, sampleRate: number, options: AdaptiveOptions = {}): Adaptive {
  const { minFrame, maxFrame, periods, silence } = { ...ADAPTIVE, ...options };
  const limit = Math.min(maxFrame, powerOfTwoBelow(recent.length));
  const newest = (n: number) => Array.prototype.slice.call(recent, recent.length - n) as number[];
  const start = Math.min(minFrame, limit);
  if (start < 2) return { pitch: undefined, frame: 0 };
  const first = newest(start);
  if (rms(first) < silence) return { pitch: undefined, frame: start };

  // What the short frame shows: the lowest of its strong peaks, on a finer grid than its bins.
  const observed = spectrumOf(first, sampleRate, start * 4);
  const peaks = findPeaks(observed, { minMagnitude: 0.1 * Math.max(...observed.magnitudes) });
  const lowest = Math.min(...peaks.map((p) => p.hz).filter((hz) => hz >= (options.minHz ?? 30)));

  let frame = Number.isFinite(lowest) ? frameFor(lowest, sampleRate, periods, start, limit) : start;
  let pitch = estimatePitch(newest(frame), sampleRate, options);
  // The pitch found says how many periods the frame holds; a low one may want more.
  if (pitch) {
    const wanted = frameFor(pitch.hz, sampleRate, periods, start, limit);
    if (wanted > frame) {
      frame = wanted;
      pitch = estimatePitch(newest(frame), sampleRate, options) ?? pitch;
    }
  }
  return { pitch, frame };
}
