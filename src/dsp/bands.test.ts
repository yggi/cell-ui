// Lifted from yggi/jambot packages/spectrum/src/bands.test.ts @ cd60e46; cell-ui's own cases follow it where there are any.
import { describe, expect, it } from 'vitest';
import { bandCentres, dbBandsInto, logBands } from './bands';
import { spectrumOf } from './fft';
import { sine, sum } from './signals';

const sampleRate = 48000;
const options = { lowHz: 27.5, highHz: 4186.01, perOctave: 24 };

describe('bandCentres', () => {
  it('runs from the low end up by a constant ratio, a band for every quarter tone, and stops at the high end', () => {
    const centres = bandCentres(options);
    expect(centres[0]).toBeCloseTo(27.5, 9);
    expect(centres.at(-1)!).toBeLessThanOrEqual(4186.01 * 1.0001);
    for (let i = 1; i < centres.length; i++) expect(centres[i]! / centres[i - 1]!).toBeCloseTo(2 ** (1 / 24), 9);
    expect(centres.length).toBe(Math.floor(24 * Math.log2(4186.01 / 27.5) + 1e-9) + 1);
  });
});

describe('logBands', () => {
  const bandOf = (hz: number) => Math.round(24 * Math.log2(hz / 27.5));

  it('puts a sine in the band of its note, in decibels below full scale, at every note of a piano', () => {
    for (let midi = 21; midi <= 108; midi++) {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      const bands = logBands(spectrumOf(sine(hz, 8192, sampleRate, { amplitude: 0.5 }), sampleRate, 16384), options);
      let top = 0;
      bands.forEach((db, i) => {
        if (db > bands[top]!) top = i;
      });
      // Half a bin of the spectrum (2.9 Hz here) is as near as a band can be told, which is more than a band low down.
      const tolerance = Math.ceil((0.5 * (sampleRate / 16384)) / (hz * (2 ** (1 / 24) - 1)) - 1e-9);
      expect(Math.abs(top - bandOf(hz)), `${midi}`).toBeLessThanOrEqual(tolerance);
      expect(bands[top]!, `${midi}`).toBeGreaterThan(20 * Math.log10(0.5) - 1.5);
      expect(bands[top]!, `${midi}`).toBeLessThan(20 * Math.log10(0.5) + 1.5);
    }
  });

  it('floors what is quiet at the floor, silence included', () => {
    const silent = logBands(spectrumOf(new Float64Array(4096), sampleRate), {
      ...options,
      floorDb: -90,
    });
    expect(Math.max(...silent)).toBe(-90);
    expect(Math.min(...silent)).toBe(-90);
  });

  it('keeps two sines an octave apart as two bands that stand out', () => {
    const x = sum([sine(220, 8192, sampleRate), sine(440, 8192, sampleRate)]);
    const bands = logBands(spectrumOf(x, sampleRate, 16384), options);
    expect(bands[bandOf(220)]!).toBeGreaterThan(-3);
    expect(bands[bandOf(440)]!).toBeGreaterThan(-3);
    expect(bands[bandOf(311)]!).toBeLessThan(-30);
  });

  it('holds a low note on a coarse spectrum to within a few bands, all a bin of its width allows', () => {
    // 4096 samples at 48 kHz: a bin is 11.7 Hz, and a quarter tone at 55 Hz is 0.8 Hz.
    const bands = logBands(spectrumOf(sine(55, 4096, sampleRate), sampleRate), options);
    let top = 0;
    bands.forEach((db, i) => {
      if (db > bands[top]!) top = i;
    });
    expect(Math.abs(top - bandOf(55))).toBeLessThanOrEqual(3); // a bin is 10 bands wide here: no better can be drawn
  });
});

import { LogAxis, logBandsInto } from './bands';
import { Spectra } from './fft';

describe('cell-ui: every band of a 24-per-octave axis from 27.5 Hz to 16 kHz', () => {
  const options = { lowHz: 27.5, highHz: 16000, perOctave: 24 };
  const centres = bandCentres(options);

  it('has the count the octaves give, each a quarter tone above the last', () => {
    expect(centres.length).toBe(Math.floor(24 * Math.log2(16000 / 27.5)) + 1);
    for (let i = 1; i < centres.length; i++) expect(centres[i]! / centres[i - 1]!).toBeCloseTo(2 ** (1 / 24), 12);
  });

  it('reads a sine at each band centre loudest in its own band, or within a bin of it where bands are narrower', () => {
    const rate = 48000;
    const reader = new Spectra(16384);
    const out = new Float64Array(centres.length);
    for (let b = 0; b < centres.length; b++) {
      const bands = logBandsInto(reader.read(sine(centres[b]!, 16384, rate), rate), centres, 24, out);
      let top = 0;
      for (let k = 1; k < bands.length; k++) if (bands[k]! > bands[top]!) top = k;
      if (top !== b) expect(Math.abs(centres[top]! - centres[b]!)).toBeLessThanOrEqual(rate / 16384);
    }
  });

  it('reads a 1 kHz sine at −6 dBFS as −6 ± 0.1 dB in its band', () => {
    const rate = 48000;
    const amplitude = 10 ** (-6 / 20);
    const bands = logBands(spectrumOf(sine(1000, 8192, rate, { amplitude }), rate), options);
    const band = Math.round(24 * Math.log2(1000 / 27.5));
    expect(Math.abs(bands[band]! + 6)).toBeLessThan(0.1);
  });

  it('reads a lone sine at its true level anywhere between bins, where a band covers a bin (200 Hz up at 8192)', () => {
    const rate = 48000;
    for (let hz = 200; hz < 12000; hz *= 1.0137) {
      const [db] = logBands(spectrumOf(sine(hz, 8192, rate, { amplitude: 0.5 }), rate), { lowHz: hz, highHz: hz, perOctave: 24 });
      expect(Math.abs(db! - 20 * Math.log10(0.5))).toBeLessThan(0.01);
    }
  });
});

describe('cell-ui: LogAxis', () => {
  const axis = new LogAxis(27.5, 14080);
  it('maps the ends to 0 and 1 and back', () => {
    expect(axis.at(27.5)).toBeCloseTo(0, 12);
    expect(axis.at(14080)).toBeCloseTo(1, 12);
    for (const x of [0, 0.25, 0.5, 1]) expect(axis.at(axis.hz(x))).toBeCloseTo(x, 12);
  });
  it('spaces octaves evenly and ticks every C in range', () => {
    expect(axis.at(880) - axis.at(440)).toBeCloseTo(axis.at(110) - axis.at(55), 12);
    expect(axis.octaves().map((hz) => Math.round(hz))).toEqual([33, 65, 131, 262, 523, 1047, 2093, 4186, 8372]);
  });
  it('refuses an axis that does not run up from above 0', () => {
    expect(() => new LogAxis(0, 100)).toThrow();
  });
});

describe('dbBandsInto (#55)', () => {
  const centres = bandCentres(options);
  const out = () => new Float64Array(centres.length);
  const top = (x: Float64Array) => x.reduce((t, v, i) => (v > x[t]! ? i : t), 0);

  it("lays an app's bins on the bands: a peak bin lands in its note's band, at its height, at every note of a piano", () => {
    const binHz = 48000 / 16384;
    for (let midi = 21; midi <= 108; midi++) {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      const db = new Float32Array(8192).fill(-120);
      db[Math.round(hz / binHz)] = -12;
      const bands = dbBandsInto({ db, binHz }, centres, 24, out());
      expect(Math.abs(top(bands) - Math.round(24 * Math.log2(hz / 27.5))), `midi ${midi}`).toBeLessThanOrEqual(1);
      // where a band is wider than a bin, the bin is read at its height; below, between it and its neighbour
      if (hz > 40 * binHz) expect(bands[top(bands)]).toBeCloseTo(-12, 9);
    }
  });

  it("reads an app's own bands as they are where they are the same bands, and between them where they are not", () => {
    const db = Float64Array.from(centres, (_, i) => -80 + (i % 7));
    dbBandsInto({ db, lowHz: 27.5, perOctave: 24 }, centres, 24, out()).forEach((v, i) => expect(v).toBeCloseTo(db[i]!, 9));
    // a semitone's bands read at the quarter tones: each between its two neighbours
    const semis = Float64Array.from({ length: 88 }, (_, i) => -90 + i);
    const read = dbBandsInto({ db: semis, lowHz: 27.5, perOctave: 12 }, centres, 24, out());
    expect(read[0]).toBeCloseTo(-90, 9);
    expect(read[1]).toBeCloseTo(-89.5, 9);
    expect(read[2]).toBeCloseTo(-89, 9);
  });

  it('floors what is quieter than the floor, and what lies outside what the app read', () => {
    const db = new Float64Array(12).fill(-200);
    db[5] = -30;
    const read = dbBandsInto({ db, lowHz: 110, perOctave: 12 }, centres, 24, out(), -90);
    expect(Math.min(...read)).toBe(-90);
    expect(read[0]).toBe(-90); // 27.5 Hz: below the app's first band
    expect(read.at(-1)).toBe(-90); // 4 kHz: above its last
    expect(Math.max(...read)).toBeCloseTo(-30, 9);
    expect(Array.from(dbBandsInto({ db: [], binHz: 3 }, centres, 24, out()))).toEqual(Array(centres.length).fill(-90));
  });
});
