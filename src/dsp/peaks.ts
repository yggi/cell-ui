// Peaks of two kinds: a take's min and max a column, at any zoom (adapted from yggi/cell-universe
// src/core/audio/render.ts `peaks` @ 79dc46d, with a pyramid of blocks so a long take opens in one pass), and the
// peaks of a spectrum, placed between the bins (lifted from yggi/jambot packages/spectrum/src/peaks.ts @ cd60e46).

import type { Spectrum } from './fft';

/** The min and max of every block of a take, made once, so a zoomed-out column reads blocks, not samples. */
export interface PeakPyramid {
  readonly samples: Float32Array;
  readonly block: number;
  readonly min: Float32Array;
  readonly max: Float32Array;
}

/** A take's blocks of `block` samples (256 by default), one pass over it. */
export function peakPyramid(samples: Float32Array, block = 256): PeakPyramid {
  const n = Math.ceil(samples.length / block);
  const min = new Float32Array(n);
  const max = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    let lo = Infinity;
    let hi = -Infinity;
    const end = Math.min(samples.length, (b + 1) * block);
    for (let i = b * block; i < end; i++) {
      const v = samples[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[b] = lo;
    max[b] = hi;
  }
  return { samples, block, min, max };
}

/**
 * The min and max of `columns` columns spanning samples `from` to `to` (fractional, either may lie outside the
 * take, where a column is 0), into `out` (min then max, two a column). A column wider than a block reads blocks.
 */
export function peakColumns(p: PeakPyramid, from: number, to: number, columns: number, out: Float32Array = new Float32Array(columns * 2)): Float32Array {
  const per = (to - from) / columns;
  const n = p.samples.length;
  for (let c = 0; c < columns; c++) {
    let a = Math.max(0, Math.floor(from + c * per));
    const b = Math.min(n, Math.max(a + 1, Math.floor(from + (c + 1) * per)));
    let lo = Infinity;
    let hi = -Infinity;
    if (per >= p.block * 2) {
      // Whole blocks inside, samples at the ragged ends.
      const firstBlock = Math.ceil(a / p.block);
      const lastBlock = Math.floor(b / p.block);
      for (let i = a; i < Math.min(b, firstBlock * p.block); i++) ((lo = Math.min(lo, p.samples[i]!)), (hi = Math.max(hi, p.samples[i]!)));
      for (let k = firstBlock; k < lastBlock; k++) ((lo = Math.min(lo, p.min[k]!)), (hi = Math.max(hi, p.max[k]!)));
      a = Math.max(a, lastBlock * p.block);
    }
    for (let i = a; i < b; i++) {
      const v = p.samples[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    out[c * 2] = lo === Infinity ? 0 : lo;
    out[c * 2 + 1] = hi === -Infinity ? 0 : hi;
  }
  return out;
}

/** A peak of a spectrum: where it is and how strong. */
export interface Peak {
  hz: number;
  /** The amplitude of the sine that makes it. */
  magnitude: number;
}

export interface PeakOptions {
  /** At most this many, the strongest. All by default. */
  count?: number;
  /** Peaks weaker than this are left out. */
  minMagnitude?: number;
}

/**
 * The local maxima of a spectrum, strongest first, each placed by a parabola through the logarithm of its bin and
 * its neighbours: a Hann window's main lobe is close to a Gaussian, so the peak lands within hundredths of a bin.
 */
export function findPeaks({ magnitudes, binHz }: Spectrum, { count = Infinity, minMagnitude = 0 }: PeakOptions = {}): Peak[] {
  const peaks: Peak[] = [];
  for (let k = 1; k < magnitudes.length - 1; k++) {
    const b = magnitudes[k]!;
    const a = magnitudes[k - 1]!;
    const c = magnitudes[k + 1]!;
    if (!(b > a && b >= c) || b <= 0 || b < minMagnitude) continue;
    const la = Math.log(Math.max(a, 1e-300));
    const lb = Math.log(b);
    const lc = Math.log(Math.max(c, 1e-300));
    const curve = la - 2 * lb + lc;
    const offset = curve === 0 ? 0 : (0.5 * (la - lc)) / curve;
    peaks.push({ hz: (k + offset) * binHz, magnitude: Math.exp(lb - 0.25 * (la - lc) * offset) });
  }
  peaks.sort((p, q) => q.magnitude - p.magnitude);
  return peaks.slice(0, count);
}
