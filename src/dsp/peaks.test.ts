// Lifted from yggi/jambot packages/spectrum/src/peaks.test.ts @ cd60e46; cell-ui's own cases follow it where there are any.
import { describe, expect, it } from 'vitest';
import { spectrumOf } from './fft';
import { findPeaks } from './peaks';
import { noise, sine, sum } from './signals';

const sampleRate = 8192;
const size = 2048; // a bin is 4 Hz
const binHz = sampleRate / size;

describe('findPeaks', () => {
  it('finds a sine between the bins to within a few hundredths of a bin, at every offset from one bin to the next', () => {
    for (const bin of [20, 100, 300, 900])
      for (let step = -10; step <= 10; step++) {
        const hz = (bin + step / 20) * binHz;
        const [peak] = findPeaks(spectrumOf(sine(hz, size, sampleRate), sampleRate));
        expect(Math.abs(peak!.hz - hz) / binHz, `${hz} Hz`).toBeLessThan(0.03);
        expect(peak!.magnitude, `${hz} Hz`).toBeGreaterThan(0.95);
        expect(peak!.magnitude, `${hz} Hz`).toBeLessThan(1.05);
      }
  });

  it('gives the strongest first, and as many as asked for', () => {
    const x = sum([sine(400, size, sampleRate, { amplitude: 0.3 }), sine(1200, size, sampleRate, { amplitude: 1 }), sine(2000, size, sampleRate, { amplitude: 0.6 })]);
    // The Hann window's side lobes are peaks too, 31 dB down, so a floor above them keeps the sines.
    const floor = { minMagnitude: 0.05 };
    const peaks = findPeaks(spectrumOf(x, sampleRate), floor);
    expect(peaks.map((p) => Math.round(p.hz))).toEqual([1200, 2000, 400]);
    expect(findPeaks(spectrumOf(x, sampleRate), { ...floor, count: 2 }).map((p) => Math.round(p.hz))).toEqual([1200, 2000]);
  });

  it('leaves out what is below the magnitude asked for', () => {
    const x = sum([sine(400, size, sampleRate, { amplitude: 0.05 }), sine(1200, size, sampleRate)]);
    const peaks = findPeaks(spectrumOf(x, sampleRate), { minMagnitude: 0.1 });
    expect(peaks.map((p) => Math.round(p.hz))).toEqual([1200]);
  });

  it('finds two sines a few bins apart as two, and no peak in nothing', () => {
    const x = sum([sine(1000, size, sampleRate), sine(1000 + 6 * binHz, size, sampleRate)]);
    expect(findPeaks(spectrumOf(x, sampleRate), { minMagnitude: 0.05 }).length).toBe(2);
    expect(findPeaks(spectrumOf(new Float64Array(size), sampleRate))).toEqual([]);
  });

  it('is not led astray by a noise floor far below the sine', () => {
    const x = sum([sine(1500, size, sampleRate), noise(size, 5, 0.001)]);
    const [peak] = findPeaks(spectrumOf(x, sampleRate), { minMagnitude: 0.1 });
    expect(Math.abs(peak!.hz - 1500)).toBeLessThan(1);
  });
});

import { peakColumns, peakPyramid } from './peaks';

describe('cell-ui: peak columns at any zoom', () => {
  const take = Float32Array.from(noise(100_003, 3, 0.3));
  const pyramid = peakPyramid(take);

  const naive = (from: number, to: number, columns: number) => {
    const out = new Float32Array(columns * 2);
    const per = (to - from) / columns;
    for (let c = 0; c < columns; c++) {
      const a = Math.max(0, Math.floor(from + c * per));
      const b = Math.min(take.length, Math.max(a + 1, Math.floor(from + (c + 1) * per)));
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = a; i < b; i++) ((lo = Math.min(lo, take[i]!)), (hi = Math.max(hi, take[i]!)));
      out[c * 2] = lo === Infinity ? 0 : lo;
      out[c * 2 + 1] = hi === -Infinity ? 0 : hi;
    }
    return out;
  };

  it('agrees with a scan of every sample, zoomed out, in and part way', () => {
    for (const [from, to, columns] of [
      [0, take.length, 800],
      [1234, 1234 + 400, 800],
      [5000.5, 77777.25, 333],
      [-1000, 2000, 300],
    ] as const)
      expect(peakColumns(pyramid, from, to, columns)).toEqual(naive(from, to, columns));
  });

  it('opens a 300 s stereo take at 48 kHz in under 100 ms', () => {
    const second = Float32Array.from(noise(48000, 1, 0.3));
    const long = new Float32Array(300 * 48000);
    for (let s = 0; s < 300; s++) long.set(second, s * 48000);
    // The best of 3, as a benchmark takes it: the bound is the code's, and one sample on a busy machine measures the machine (#27).
    let best = Infinity;
    for (let run = 0; run < 3; run++) {
      const t0 = performance.now();
      for (let ch = 0; ch < 2; ch++) peakColumns(peakPyramid(long), 0, long.length, 1600);
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(100);
  });
});
