import { describe, expect, it } from 'vitest';
import { bandCentres } from './bands';
import { ScalogramJob, pyramidLevelOf, scalogramOf, scalogramShape } from './cwt';
import { noise, sine, sum, sweep } from './signals';

const RATE = 48000;
const db = (byte: number, floorDb = -90) => (byte / 255) * -floorDb + floorDb;
const column = (g: ReturnType<typeof scalogramOf>, c: number) => g.levels.subarray(c * g.bands, (c + 1) * g.bands);

describe('scalogram', () => {
  it('reads a full-scale sine at its band 0 dBFS, on the take and on the halved levels, and two semitones off 12 dB lower', () => {
    for (const band of [5, 54, 115]) {
      const hz = 20 * 2 ** (band / 12);
      const g = scalogramOf(sine(hz, RATE, RATE), RATE);
      const row = column(g, Math.floor(g.columns / 2));
      expect(db(row[band]!)).toBeCloseTo(0, 0);
      expect(Math.max(db(row[band - 2]!), db(row[band + 2]!))).toBeLessThan(-12);
    }
    // 25 Hz reads the eighth level down, 15 kHz the take itself
    expect(pyramidLevelOf(25, RATE)).toBe(8);
    expect(pyramidLevelOf(15000, RATE)).toBe(0);
  });

  it("keeps a chirp's ridge within one band of its frequency at every column: 20 Hz to 20 kHz over 30 s", () => {
    const g = scalogramOf(sweep(20, 20000, 30 * RATE, RATE), RATE);
    let worst = 0;
    for (let c = 0; c < g.columns; c++) {
      const row = column(g, c);
      let best = 0;
      for (let b = 1; b < g.bands; b++) if (row[b]! > row[best]!) best = b;
      const want = (12 * Math.log2(1000) * (g.start + c * g.hop)) / (30 * RATE);
      if (want <= g.bands - 1) worst = Math.max(worst, Math.abs(best - want));
    }
    expect(worst).toBeLessThanOrEqual(1);
  });

  it('draws the picture a full-rate Morlet transform draws, within 1 dB above −40', () => {
    const x = sum([sine(31, RATE, RATE, { amplitude: 0.5 }), sine(440, RATE, RATE, { amplitude: 0.3 }), sine(7000, RATE, RATE, { amplitude: 0.2 }), noise(RATE, 7, 0.01)]);
    const g = scalogramOf(x, RATE, { maxColumns: 12, minHop: 1 });
    // The reference: every wavelet at the take's own rate, nothing halved.
    const centres = bandCentres(g);
    let loud = 0;
    let quiet = 0;
    for (let c = 0; c < g.columns; c++) {
      const at = g.start + c * g.hop;
      for (let b = 0; b < g.bands; b++) {
        const hz = centres[b]!;
        const sigma = (20 / (2 * Math.PI * hz)) * RATE;
        const reach = Math.ceil(3 * sigma);
        let w = 0;
        let re = 0;
        let im = 0;
        for (let n = -reach; n <= reach; n++) {
          const g0 = Math.exp(-0.5 * (n / sigma) ** 2);
          w += g0;
          const v = at + n >= 0 && at + n < x.length ? x[at + n]! : 0;
          re += g0 * Math.cos((2 * Math.PI * hz * n) / RATE) * v;
          im += g0 * Math.sin((2 * Math.PI * hz * n) / RATE) * v;
        }
        const ref = 20 * Math.log10(Math.max(1e-9, (2 / w) * Math.hypot(re, im)));
        const off = Math.abs(db(column(g, c)[b]!) - ref);
        if (ref > -40) loud = Math.max(loud, off);
        else if (ref > -60 && c > 0) quiet = Math.max(quiet, off);
      }
    }
    // A byte is 0.35 dB; above −40 dB, 0.76 dB at most. Below it, in the skirts of the sines and the noise, the
    // halving's filters show: up to 4.2 dB from −60 to −40, and at the first column up to 9 dB, where their ringing
    // before sample 0 is not kept (left out here).
    expect(loud).toBeLessThan(1);
    expect(quiet).toBeLessThan(5);
  });

  it('fills as the samples arrive, ending equal to the whole take', () => {
    const x = Float32Array.from(sum([sweep(40, 8000, 3 * RATE, RATE, 0.5), noise(3 * RATE, 3, 0.05)]));
    const whole = scalogramOf(x, RATE);
    const job = new ScalogramJob(x, RATE);
    const seen: number[] = [];
    for (let received = 0; received < x.length; received += RATE / 2) {
      job.step(Infinity, received);
      seen.push(job.done);
    }
    // columns wait for what their wavelets reach, so a half second in, few are done, and none was done twice
    expect(seen[1]).toBeLessThan(whole.columns / 6);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    job.step();
    expect(job.complete).toBe(true);
    expect(job.levels).toEqual(whole.levels);
  });

  it("takes the spectrogram's columns and bands, its size the lowest wavelet's support", () => {
    const s = scalogramShape(30 * RATE, RATE);
    // 1 440 000 samples a column every 352 (the most columns, 4096, at a hop a whole sample): 4091 columns
    expect([s.columns, s.bands, s.hop]).toEqual([4091, 120, 352]);
    expect(s.size).toBe(2 * Math.ceil((3 * 20 * RATE) / (2 * Math.PI * 20)) + 1);
  });
});
