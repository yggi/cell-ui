// A take's spectrogram, computed a few columns at a time, so the analysis worker (src/web/worker.ts) and the main
// thread's fallback run the same code, a long take fills in while it is read, and a zoomed view gets its own span. The reference is
// cells' `waterfall()` @ 62fee57: a 4096-sample Hann window, 12 bands an octave, 20 Hz to 20 kHz. Levels are kept
// as bytes, floor to 0 dBFS onto 0 to 255: a 300 s take's 4096 columns are half a megabyte, transferred, not copied.

import { bandCentres, logBandsInto } from './bands';
import { Spectra } from './fft';

export interface SpectrogramOptions {
  /** The window and the transform, samples: 4096 by default. */
  size?: number;
  perOctave?: number;
  lowHz?: number;
  highHz?: number;
  /** The level that reads as 0: −90 dBFS by default. */
  floorDb?: number;
  /** The first sample of the span read, and the one past its end: the whole take by default. */
  from?: number;
  to?: number;
  /** At most this many columns, whatever the span's length: 4096 by default. */
  maxColumns?: number;
  /** At least this many samples between columns: 256 by default. */
  minHop?: number;
}

/** A spectrogram's shape: how many columns of how many bands, and where they lie. */
export interface SpectrogramShape {
  readonly columns: number;
  readonly bands: number;
  /** The sample column 0 is centred on; column c is centred on `start + c · hop`. */
  readonly start: number;
  /** Samples between columns. */
  readonly hop: number;
  readonly size: number;
  readonly sampleRate: number;
  readonly lowHz: number;
  readonly highHz: number;
  readonly perOctave: number;
  readonly floorDb: number;
}

/** A spectrogram as a view reads it: its shape, its levels (column by column, lowest band first), and how many columns are ready. */
export interface Spectrogram extends SpectrogramShape {
  readonly levels: Uint8Array;
  readonly ready: number;
}

/** The shape of a spectrogram of `length` samples (the span `from`…`to` of them, when given). */
export function spectrogramShape(length: number, sampleRate: number, o: SpectrogramOptions = {}): SpectrogramShape {
  const size = o.size ?? 4096;
  const lowHz = o.lowHz ?? 20;
  const highHz = Math.min(o.highHz ?? 20000, sampleRate / 2);
  const perOctave = o.perOctave ?? 12;
  const start = Math.max(0, Math.floor(o.from ?? 0));
  const span = Math.max(1, Math.min(length, Math.ceil(o.to ?? length)) - start);
  const hop = Math.max(o.minHop ?? 256, Math.ceil(span / (o.maxColumns ?? 4096)));
  return {
    columns: Math.max(1, Math.ceil(span / hop)),
    bands: bandCentres({ lowHz, highHz, perOctave }).length,
    start,
    hop,
    size,
    sampleRate,
    lowHz,
    highHz,
    perOctave,
    floorDb: o.floorDb ?? -90,
  };
}

/** A level in dB as a byte, the floor at 0 and 0 dBFS at 255. */
export const levelByte = (db: number, floorDb: number): number => Math.max(0, Math.min(255, Math.round((255 * (db - floorDb)) / -floorDb)));

/**
 * A spectrogram of a span of `samples`, computed a few columns at a time: `step` computes the columns whose
 * windows have arrived (the first `received` samples, all of them by default), at most `most`, and says which.
 * The samples may still be arriving: a column waits until its window has, unless `received` is the whole take.
 */
export class SpectrogramJob {
  readonly shape: SpectrogramShape;
  readonly levels: Uint8Array<ArrayBuffer>;
  /** Columns computed. */
  done = 0;
  private readonly spectra: Spectra;
  private readonly frame: Float32Array;
  private readonly centres: Float64Array;
  private readonly db: Float64Array;

  constructor(
    private readonly samples: ArrayLike<number>,
    sampleRate: number,
    options: SpectrogramOptions = {},
  ) {
    this.shape = spectrogramShape(samples.length, sampleRate, options);
    const s = this.shape;
    this.levels = new Uint8Array(s.columns * s.bands);
    this.spectra = new Spectra(s.size);
    this.frame = new Float32Array(s.size);
    this.centres = bandCentres(s);
    this.db = new Float64Array(s.bands);
  }

  get complete(): boolean {
    return this.done === this.shape.columns;
  }

  /** Compute up to `most` columns that can be; returns the columns computed, `[from, to)`. */
  step(most = Infinity, received = this.samples.length): [number, number] {
    const { start, hop, size, columns, bands, sampleRate, perOctave, floorDb } = this.shape;
    const from = this.done;
    const half = size / 2;
    const whole = received >= this.samples.length;
    while (this.done < columns && this.done - from < most) {
      const centre = start + this.done * hop;
      if (!whole && centre + half > received) break;
      const first = centre - half;
      for (let i = 0; i < size; i++) {
        const k = first + i;
        this.frame[i] = k >= 0 && k < received ? this.samples[k]! : 0;
      }
      logBandsInto(this.spectra.read(this.frame, sampleRate), this.centres, perOctave, this.db, floorDb);
      const row = this.done * bands;
      for (let b = 0; b < bands; b++) this.levels[row + b] = levelByte(this.db[b]!, floorDb);
      this.done++;
    }
    return [from, this.done];
  }
}

/** A take's whole spectrogram at once: what a test, or a tool, reads. */
export function spectrogramOf(samples: ArrayLike<number>, sampleRate: number, options: SpectrogramOptions = {}): Spectrogram {
  const job = new SpectrogramJob(samples, sampleRate, options);
  job.step();
  return { ...job.shape, levels: job.levels, ready: job.done };
}

/**
 * Bands folded onto one octave, each pitch class the loudest of its octaves (Cell studio's tonal spectrum,
 * `ScopeView.svelte` @ c9da3f3): `perOctave` values out, the first at the lowest band's pitch class.
 */
export function foldOctaves(db: ArrayLike<number>, perOctave: number, out: Float64Array, floorDb = -90): Float64Array {
  out.fill(floorDb);
  for (let b = 0; b < db.length; b++) {
    const k = b % perOctave;
    if (db[b]! > out[k]!) out[k] = db[b]!;
  }
  return out;
}
