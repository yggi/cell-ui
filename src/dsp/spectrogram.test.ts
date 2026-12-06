import { describe, expect, it } from 'vitest';
import { bandCentres } from './bands';
import { sine } from './signals';
import { SpectrogramJob, foldOctaves, levelByte, spectrogramOf, spectrogramShape } from './spectrogram';

const RATE = 48000;

describe('spectrogram', () => {
  it('is cells’ reference shape: 4096 Hann, 12 an octave, 20 Hz to 20 kHz', () => {
    const s = spectrogramShape(RATE * 10, RATE);
    expect([s.size, s.perOctave, s.lowHz, s.highHz]).toEqual([4096, 12, 20, 20000]);
    expect(s.bands).toBe(bandCentres({ lowHz: 20, highHz: 20000, perOctave: 12 }).length);
    expect(s.bands).toBe(120);
  });

  it('keeps at most 4096 columns, and a hop of at least 256', () => {
    expect(spectrogramShape(RATE * 300, RATE).columns).toBeLessThanOrEqual(4096);
    expect(spectrogramShape(RATE * 300, RATE).hop).toBe(Math.ceil((RATE * 300) / 4096));
    expect(spectrogramShape(RATE, RATE).hop).toBe(256);
    expect(spectrogramShape(RATE, RATE).columns).toBe(Math.ceil(RATE / 256));
  });

  it('reads a span of a take, its columns where the whole take’s would be', () => {
    const x = sine(1000, 256 * 800, RATE, { amplitude: 0.3 });
    const whole = spectrogramOf(x, RATE, { maxColumns: 1e9 });
    const span = spectrogramOf(x, RATE, { from: 256 * 200, to: 256 * 400, maxColumns: 1e9 });
    expect([span.start, span.hop, span.columns]).toEqual([256 * 200, 256, 200]);
    const c0 = 200;
    expect(span.levels).toEqual(whole.levels.subarray(c0 * whole.bands, (c0 + span.columns) * whole.bands));
  });

  it('finds a sine in its band in every column, at its level', () => {
    const g = spectrogramOf(sine(440, RATE * 2, RATE, { amplitude: 0.5 }), RATE);
    const centres = bandCentres(g);
    const want = centres.reduce((best, c, i) => (Math.abs(Math.log(c / 440)) < Math.abs(Math.log(centres[best]! / 440)) ? i : best), 0);
    // Away from the ends, where the window reaches past the take.
    for (let c = 16; c < g.columns - 16; c++) {
      const col = g.levels.subarray(c * g.bands, (c + 1) * g.bands);
      expect(col.indexOf(Math.max(...col))).toBe(want);
      expect(col[want]).toBeGreaterThanOrEqual(levelByte(-6.5, -90));
    }
  });

  it('is the same however its samples arrive and however many columns a step', () => {
    const x = sine(1000, RATE, RATE, { amplitude: 0.3 });
    const whole = spectrogramOf(x, RATE);
    const job = new SpectrogramJob(x, RATE);
    let seen = 0;
    for (let received = 7001; received < x.length; received += 7001) {
      const [from, to] = job.step(5, received);
      expect(from).toBe(seen);
      seen = to;
      job.step(Infinity, received);
      seen = job.done;
    }
    job.step();
    expect(job.complete).toBe(true);
    expect(job.levels).toEqual(whole.levels);
  });

  it('computes no column before its window has arrived', () => {
    const job = new SpectrogramJob(new Float32Array(RATE), RATE);
    job.step(Infinity, 2048 + 256 * 3);
    expect(job.done).toBe(4); // centres 0, 256, 512, 768: each needs 2048 after it
  });

  it('folds octaves onto one, each pitch class the loudest', () => {
    const out = foldOctaves([-50, -40, -30, -60, -10, -70], 3, new Float64Array(3));
    expect([...out]).toEqual([-50, -10, -30]);
  });

  it('maps levels to bytes, floor to 0 and 0 dBFS to 255', () => {
    expect(levelByte(-90, -90)).toBe(0);
    expect(levelByte(0, -90)).toBe(255);
    expect(levelByte(-120, -90)).toBe(0);
    expect(levelByte(6, -90)).toBe(255);
  });
});
