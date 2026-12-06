// A take's scalogram (yggi/cell-ui#9): the magnitude of a Morlet continuous wavelet transform, time against scale,
// on the spectrogram's bands (12 an octave, 20 Hz to 20 kHz) and in its bytes, so the analysis worker, the renderer
// and a zoomed span treat the two alike. Computed as a multirate constant-Q bank: the take is halved an octave at a
// time by a half-band filter, and each band's wavelet is evaluated directly at each column on the level where a
// period is 5 to 10 samples, so no kernel is longer than about 200 taps whatever the frequency. Chosen over a CWT by
// FFT, one transform of the whole take a scale: measured in `cwt.test.ts`'s comparison and `tools/scalogram/bench.mjs`.

import { bandCentres } from './bands';
import { SpectrogramJob, levelByte, spectrogramShape, type Spectrogram, type SpectrogramOptions, type SpectrogramShape } from './spectrogram';

export interface ScalogramOptions extends SpectrogramOptions {
  /**
   * How many cycles a wavelet's σ spans, times 2π: 20 by default, so a band is ±1 semitone wide at half height
   * (notes a whole tone apart resolve) and its time σ is 20 / (2π f): 160 ms at 20 Hz, 3.2 ms at 1 kHz.
   */
  cycles?: number;
}

/** The half-band filter that halves an octave: a 63-tap Blackman-windowed sinc, passing to 0.2 of the rate, stopping from 0.3 (−74 dB). */
const HALF_BAND = (() => {
  const n = 63;
  const h = new Float64Array(n);
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const t = k - (n - 1) / 2;
    const sinc = t === 0 ? 0.5 : Math.sin(Math.PI * 0.5 * t) / (Math.PI * t);
    const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * k) / (n - 1)) + 0.08 * Math.cos((4 * Math.PI * k) / (n - 1));
    h[k] = sinc * w;
    sum += h[k]!;
  }
  for (let k = 0; k < n; k++) h[k]! /= sum;
  return h;
})();
const HALF = (HALF_BAND.length - 1) / 2;

/** A band's place in the bank: which level it reads, and its wavelet there. */
interface Band {
  level: number;
  /** The kernel's half length, in the level's samples. */
  reach: number;
  re: Float32Array;
  im: Float32Array;
}

/** The level a band reads: the most halvings that leave it at most 0.2 of the rate (inside the filters' passband). */
export const pyramidLevelOf = (hz: number, sampleRate: number) => Math.max(0, Math.floor(Math.log2((0.2 * sampleRate) / hz)));

function bandsOf(centres: Float64Array, sampleRate: number, cycles: number): Band[] {
  return Array.from(centres, (hz) => {
    const level = pyramidLevelOf(hz, sampleRate);
    const rate = sampleRate / 2 ** level;
    const sigma = (cycles / (2 * Math.PI * hz)) * rate;
    const reach = Math.ceil(3 * sigma);
    const re = new Float32Array(2 * reach + 1);
    const im = new Float32Array(2 * reach + 1);
    let sum = 0;
    for (let n = -reach; n <= reach; n++) sum += Math.exp(-0.5 * (n / sigma) ** 2);
    // A sine of amplitude 1 at the band's centre reads 1, so 0 dBFS, as the spectrogram's bands do.
    const k = 2 / sum;
    for (let n = -reach; n <= reach; n++) {
      const g = k * Math.exp(-0.5 * (n / sigma) ** 2);
      const phase = (2 * Math.PI * hz * n) / rate;
      re[n + reach] = g * Math.cos(phase);
      im[n + reach] = -g * Math.sin(phase);
    }
    return { level, reach, re, im };
  });
}

/** The shape of a take's scalogram: the spectrogram's columns and bands, its `size` the lowest wavelet's support in samples. */
export function scalogramShape(length: number, sampleRate: number, o: ScalogramOptions = {}): SpectrogramShape {
  const s = spectrogramShape(length, sampleRate, o);
  const cycles = o.cycles ?? 20;
  return { ...s, size: 2 * Math.ceil((3 * cycles * sampleRate) / (2 * Math.PI * s.lowHz)) + 1 };
}

/**
 * A scalogram of a span of `samples`, computed a few columns at a time as `SpectrogramJob` is: `step` halves what
 * has arrived into the levels, then computes the columns every level holds the samples for, at most `most`.
 */
export class ScalogramJob {
  readonly shape: SpectrogramShape;
  readonly levels: Uint8Array<ArrayBuffer>;
  /** Columns computed. */
  done = 0;
  private readonly bands: Band[];
  /** Level 0 is the take; level o its samples halved o times, `filled[o]` of them computed. */
  private readonly pyramid: Float32Array[];
  private readonly filled: number[];
  /** The longest reach on each level, so a column knows what it waits for. */
  private readonly reach: number[];

  constructor(
    private readonly samples: ArrayLike<number>,
    sampleRate: number,
    options: ScalogramOptions = {},
  ) {
    this.shape = scalogramShape(samples.length, sampleRate, options);
    const s = this.shape;
    this.levels = new Uint8Array(s.columns * s.bands);
    this.bands = bandsOf(bandCentres(s), sampleRate, options.cycles ?? 20);
    const top = Math.max(...this.bands.map((b) => b.level));
    this.pyramid = [];
    this.filled = [];
    this.reach = [];
    let length = samples.length;
    for (let o = 1; o <= top; o++) {
      length = Math.ceil(length / 2);
      this.pyramid[o] = new Float32Array(length);
      this.filled[o] = 0;
    }
    for (let o = 0; o <= top; o++) this.reach[o] = 0;
    for (const b of this.bands) this.reach[b.level] = Math.max(this.reach[b.level]!, b.reach);
  }

  get complete(): boolean {
    return this.done === this.shape.columns;
  }

  /** Halve what has arrived down the levels: a sample of level o once the 63 it is filtered from have arrived. */
  private halve(received: number, whole: boolean): number[] {
    const known = [received];
    for (let o = 1; o < this.pyramid.length; o++) {
      const out = this.pyramid[o]!;
      const below = known[o - 1]!;
      const from = o === 1 ? this.samples : this.pyramid[o - 1]!;
      const length = o === 1 ? this.samples.length : this.pyramid[o - 1]!.length;
      // y[m] = Σ h[k] · x[2m + k − HALF]: wait for x up to 2m + HALF unless the level below is whole.
      const can = whole ? out.length : Math.max(0, Math.min(out.length, Math.floor((below - 1 - HALF) / 2) + 1));
      for (let m = this.filled[o]!; m < can; m++) {
        const at = 2 * m - HALF;
        // A half-band's taps are zero at even distances from its centre: only the centre and the even k are read.
        let acc = at + HALF < length ? HALF_BAND[HALF]! * from[at + HALF]! : 0;
        for (let k = 0; k < HALF_BAND.length; k += 2) {
          const i = at + k;
          if (i >= 0 && i < length) acc += HALF_BAND[k]! * from[i]!;
        }
        out[m] = acc;
      }
      this.filled[o] = Math.max(this.filled[o]!, can);
      known[o] = this.filled[o]!;
    }
    return known;
  }

  /** Compute up to `most` columns that can be; returns the columns computed, `[from, to)`. */
  step(most = Infinity, received = this.samples.length): [number, number] {
    const { start, hop, columns, bands, floorDb } = this.shape;
    const whole = received >= this.samples.length;
    const known = this.halve(received, whole);
    const from = this.done;
    const floor = 10 ** (floorDb / 20);
    while (this.done < columns && this.done - from < most) {
      const centre = start + this.done * hop;
      // Every level must hold the samples its longest wavelet reaches, unless the take is whole.
      if (!whole && known.some((k, o) => Math.round(centre / 2 ** o) + this.reach[o]! >= k)) break;
      const row = this.done * bands;
      for (let b = 0; b < bands; b++) {
        const band = this.bands[b]!;
        const x = band.level === 0 ? this.samples : this.pyramid[band.level]!;
        const length = band.level === 0 ? this.samples.length : x.length;
        const at = Math.round(centre / 2 ** band.level) - band.reach;
        const { re, im } = band;
        let sr = 0;
        let si = 0;
        const n0 = Math.max(0, -at);
        const n1 = Math.min(re.length, length - at);
        for (let n = n0; n < n1; n++) {
          const v = x[at + n]!;
          sr += re[n]! * v;
          si += im[n]! * v;
        }
        const magnitude = Math.sqrt(sr * sr + si * si);
        this.levels[row + b] = levelByte(20 * Math.log10(Math.max(floor, magnitude)), floorDb);
      }
      this.done++;
    }
    return [from, this.done];
  }
}

/** A take's whole scalogram at once: what a test, or a tool, reads. */
export function scalogramOf(samples: ArrayLike<number>, sampleRate: number, options: ScalogramOptions = {}): Spectrogram {
  const job = new ScalogramJob(samples, sampleRate, options);
  job.step();
  return { ...job.shape, levels: job.levels, ready: job.done };
}

/** What the analysis worker is asked for: a spectrogram (`fourier`, the default) or a scalogram (`wavelet`). */
export interface GridOptions extends ScalogramOptions {
  transform?: 'fourier' | 'wavelet';
}

/** A grid's shape, by its transform. */
export const gridShape = (length: number, sampleRate: number, o: GridOptions = {}): SpectrogramShape =>
  o.transform === 'wavelet' ? scalogramShape(length, sampleRate, o) : spectrogramShape(length, sampleRate, o);

/** A grid's job, by its transform: the worker and the page's fallback run whichever was asked. */
export const gridJob = (samples: ArrayLike<number>, sampleRate: number, o: GridOptions = {}): SpectrogramJob | ScalogramJob =>
  o.transform === 'wavelet' ? new ScalogramJob(samples, sampleRate, o) : new SpectrogramJob(samples, sampleRate, o);
