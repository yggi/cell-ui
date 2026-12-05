// Adapted from yggi/jambot packages/spectrum/src/bands.ts @ cd60e46 (bands a constant ratio apart, the max over
// the bins a band covers, interpolated below a bin), a band's peak read at its true height between bins, with `logBandsInto` for a live view; `LogAxis` after
// quintenzirkel src/2-raster/measure.js `axX` @ 5166260 and cell-studio src/layout/timeview.ts `yOf`/`hzOf` @ c9da3f3.

import type { Spectrum } from './fft';

export interface BandOptions {
  /** The centre of the first band, in Hz. */
  lowHz: number;
  /** No band is centred above this, in Hz. */
  highHz: number;
  /** Bands to an octave: 12 for a semitone each, 24 for a quarter tone. */
  perOctave: number;
  /** What is quieter reads as this, in dB: −90 by default. */
  floorDb?: number;
}

/** The centre of every band, in Hz. */
export function bandCentres({ lowHz, highHz, perOctave }: BandOptions): Float64Array {
  const count = Math.floor(perOctave * Math.log2(highHz / lowHz) + 1e-9) + 1;
  return Float64Array.from({ length: count }, (_, i) => lowHz * 2 ** (i / perOctave));
}

/** The spectrum's magnitude in each band, in dB below full scale, floored. */
export function logBands(spectrum: Spectrum, options: BandOptions): Float64Array {
  const centres = bandCentres(options);
  return logBandsInto(spectrum, centres, options.perOctave, new Float64Array(centres.length), options.floorDb);
}

/** `logBands` into `out`, over centres computed once: what a live view calls each frame. */
export function logBandsInto({ magnitudes, binHz }: Spectrum, centres: Float64Array, perOctave: number, out: Float64Array, floorDb = -90): Float64Array {
  const floor = 10 ** (floorDb / 20);
  const half = 2 ** (1 / (2 * perOctave));
  const last = magnitudes.length - 1;
  for (let b = 0; b < centres.length; b++) {
    const centre = centres[b]!;
    const lowBin = Math.ceil(centre / half / binHz);
    const highBin = Math.floor((centre * half) / binHz);
    let magnitude: number;
    if (highBin >= lowBin) {
      magnitude = 0;
      let top = -1;
      for (let k = Math.max(0, lowBin); k <= Math.min(last, highBin); k++) if (magnitudes[k]! > magnitude) ((magnitude = magnitudes[k]!), (top = k));
      // A sine between two bins reads up to 1.4 dB low through a Hann window; a peak is read at its true height,
      // by the Hann window's own lobe.
      if (top > 0 && top < last && magnitudes[top - 1]! < magnitude && magnitudes[top + 1]! <= magnitude) magnitude = peakHeight(magnitudes, top);
    } else {
      // Narrower than a bin: between its two neighbours.
      const at = Math.min(last, Math.max(0, centre / binHz));
      const k = Math.min(last - 1, Math.floor(at));
      magnitude = magnitudes[k]! + (at - k) * (magnitudes[k + 1]! - magnitudes[k]!);
    }
    out[b] = 20 * Math.log10(Math.max(magnitude, floor));
  }
  return out;
}

/**
 * The height of a spectral peak at bin `k`, exact for a lone sine through a Hann window: its larger neighbour's
 * ratio r to it places the sine d = (2r − 1)/(r + 1) bins off, where the window's lobe is sinc(d)/(1 − d²) of its top.
 */
function peakHeight(m: Float64Array, k: number): number {
  const top = m[k]!;
  const r = Math.max(m[k - 1]!, m[k + 1]!) / top;
  const d = (2 * r - 1) / (r + 1);
  if (d <= 1e-9) return top;
  const lobe = Math.sin(Math.PI * d) / (Math.PI * d) / (1 - d * d);
  return top / lobe;
}

/** A logarithmic frequency axis from `lowHz` to `highHz` onto 0…1, its inverse, and its octave ticks. */
export class LogAxis {
  readonly lowHz: number;
  readonly highHz: number;
  private readonly span: number;

  constructor(lowHz: number, highHz: number) {
    if (!(lowHz > 0 && highHz > lowHz)) throw new Error(`a log axis runs up from above 0 Hz, not ${lowHz} to ${highHz}`);
    this.lowHz = lowHz;
    this.highHz = highHz;
    this.span = Math.log(highHz / lowHz);
  }

  /** Where `hz` lies, 0 at the low end and 1 at the high. */
  at(hz: number): number {
    return Math.log(hz / this.lowHz) / this.span;
  }

  /** The frequency at `x`, the inverse of `at`. */
  hz(x: number): number {
    return this.lowHz * Math.exp(x * this.span);
  }

  /** Every C in range (C0 = 16.35 Hz at A4 = 440), as Hz. */
  octaves(a4 = 440): number[] {
    const c0 = a4 * 2 ** (-57 / 12);
    const out: number[] = [];
    for (let o = Math.ceil(Math.log2(this.lowHz / c0) - 1e-9); c0 * 2 ** o <= this.highHz * (1 + 1e-9); o++) out.push(c0 * 2 ** o);
    return out;
  }
}
