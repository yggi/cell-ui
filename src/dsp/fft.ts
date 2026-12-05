// Adapted from yggi/jambot packages/spectrum/src/fft.ts @ cd60e46: the same transform, window and scaling, with
// its twiddles taken from a table kept a size, and `Spectra`, which reuses its buffers so a live view allocates
// nothing a frame (decision 004).

/** Whether `n` is a power of two, 1 included. */
export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0;
}

const twiddles = new Map<number, { cos: Float64Array; sin: Float64Array }>();

/** cos and sin of −2πk/n for k below n/2, computed once a size. */
function twiddlesOf(n: number) {
  let t = twiddles.get(n);
  if (!t) {
    const half = n >> 1;
    t = { cos: new Float64Array(half), sin: new Float64Array(half) };
    for (let k = 0; k < half; k++) {
      t.cos[k] = Math.cos((-2 * Math.PI * k) / n);
      t.sin[k] = Math.sin((-2 * Math.PI * k) / n);
    }
    twiddles.set(n, t);
  }
  return t;
}

/** The discrete Fourier transform of `re` + i·`im`, in place (radix 2, in time): X[k] = Σ x[j] · e^(−2πi·jk/n). */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (im.length !== n) throw new Error('re and im must be one length');
  if (!isPowerOfTwo(n)) throw new Error(`the size ${n} is not a power of two`);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const r = re[i]!;
      re[i] = re[j]!;
      re[j] = r;
      const m = im[i]!;
      im[i] = im[j]!;
      im[j] = m;
    }
  }
  const { cos, sin } = twiddlesOf(n);
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const stride = n / size;
    for (let k = 0; k < half; k++) {
      const wr = cos[k * stride]!;
      const wi = sin[k * stride]!;
      for (let start = 0; start < n; start += size) {
        const a = start + k;
        const b = a + half;
        const tr = re[b]! * wr - im[b]! * wi;
        const ti = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
      }
    }
  }
}

/** The Hann window of `n` samples: 0 at the first, 1 in the middle, and it sums to n/2. */
export function hann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

/** The magnitudes of a frame's spectrum, bin by bin from 0 Hz to the Nyquist. */
export interface Spectrum {
  /** Bins 0 to size/2, each a sine's amplitude: one that sits on a bin reads as its own amplitude. */
  magnitudes: Float64Array;
  /** The width of a bin, in Hz. */
  binHz: number;
  sampleRate: number;
}

/**
 * The magnitude spectrum of `samples` through a Hann window; `size` is the transform's, a power of two at least
 * as long as the frame (zeros pad it, which interpolates the spectrum and does not sharpen it).
 */
export function spectrumOf(samples: ArrayLike<number>, sampleRate: number, size: number = samples.length): Spectrum {
  return new Spectra(samples.length, size).read(samples, sampleRate);
}

/**
 * A spectrum reader for frames of one length, its window and buffers made once: `read` fills and returns the
 * same `Spectrum` each time, so a view reading every frame allocates nothing.
 */
export class Spectra {
  readonly frame: number;
  readonly size: number;
  private readonly window: Float64Array;
  private readonly gain: number;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly out: Spectrum;

  constructor(frame: number, size: number = frame) {
    if (!isPowerOfTwo(size) || size < frame) throw new Error(`the size ${size} must be a power of two, not smaller than ${frame}`);
    this.frame = frame;
    this.size = size;
    this.window = hann(frame);
    let gain = 0;
    for (let i = 0; i < frame; i++) gain += this.window[i]!;
    this.gain = gain;
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
    this.out = { magnitudes: new Float64Array(size / 2 + 1), binHz: 0, sampleRate: 0 };
  }

  /** The spectrum of the newest `frame` samples of `samples` (all of them when it is that long). */
  read(samples: ArrayLike<number>, sampleRate: number): Spectrum {
    const { re, im, window, frame } = this;
    const from = Math.max(0, samples.length - frame);
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < frame && from + i < samples.length; i++) re[i] = samples[from + i]! * window[i]!;
    fft(re, im);
    const m = this.out.magnitudes;
    // A sine of amplitude A leaves A/2 · Σ window in its bin, and again in its mirror.
    for (let k = 0; k < m.length; k++) m[k] = (2 * Math.hypot(re[k]!, im[k]!)) / this.gain;
    this.out.binHz = sampleRate / this.size;
    this.out.sampleRate = sampleRate;
    return this.out;
  }
}

/** The autocorrelation of a frame at every lag below its length, through the transform (n log n, not n²). */
export function autocorrelation(samples: ArrayLike<number>): Float64Array {
  const n = samples.length;
  let size = 1;
  while (size < 2 * n) size *= 2; // room for a lag without wrapping round
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < n; i++) re[i] = samples[i]!;
  fft(re, im);
  for (let k = 0; k < size; k++) {
    re[k] = re[k]! ** 2 + im[k]! ** 2;
    im[k] = 0;
  }
  fft(re, im); // the power spectrum is real and even, so the forward transform is its inverse up to 1/size
  const r = new Float64Array(n);
  for (let lag = 0; lag < n; lag++) r[lag] = re[lag]! / size;
  return r;
}
