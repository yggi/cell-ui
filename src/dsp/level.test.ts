// Lifted from yggi/jambot packages/spectrum/src/level.test.ts @ cd60e46; cell-ui's own cases follow it where there are any.
import { describe, expect, it } from 'vitest';
import { levelOf, rms } from './level';
import { sine } from './signals';

describe('levelOf', () => {
  it('reads a sine by its rms, its peak and its decibels below full scale', () => {
    const level = levelOf(sine(440, 48000, 48000, { amplitude: 0.5 }));
    expect(level.rms).toBeCloseTo(0.5 / Math.SQRT2, 6);
    expect(level.peak).toBeCloseTo(0.5, 4);
    expect(level.db).toBeCloseTo(20 * Math.log10(0.5 / Math.SQRT2), 4); // −9.03 dB
  });

  it('reads a full-scale square as 0 dB, and silence as minus infinity with no rms', () => {
    const square = Float64Array.from({ length: 100 }, (_, i) => (i % 2 ? 1 : -1));
    expect(levelOf(square).db).toBeCloseTo(0, 9);
    expect(levelOf(new Float64Array(100))).toEqual({ rms: 0, peak: 0, db: -Infinity });
    expect(levelOf(new Float64Array(0))).toEqual({ rms: 0, peak: 0, db: -Infinity });
  });

  it('has rms on its own, 0 for no samples', () => {
    expect(rms([3, 4])).toBeCloseTo(Math.sqrt(12.5), 12);
    expect(rms([])).toBe(0);
  });
});

import { Ballistics, CLIP, amplitudeOf, dbOf } from './level';

describe('cell-ui: dB and gain', () => {
  it('converts both ways', () => {
    for (const db of [-60, -6, 0, 12]) expect(dbOf(amplitudeOf(db))).toBeCloseTo(db, 12);
    expect(dbOf(0)).toBe(-Infinity);
  });
  it('measures after the gain', () => {
    const x = sine(1000, 4800, 48000, { amplitude: 0.25 });
    expect(levelOf(x, 2).peak).toBeCloseTo(0.5, 3);
  });
});

describe('cell-ui: Ballistics', () => {
  const frame = (amplitude: number) => sine(1000, 480, 48000, { amplitude });

  it('rises fast and falls slowly', () => {
    const m = new Ballistics({ attackMs: 10, releaseMs: 300 });
    m.step(frame(0.5), 50);
    expect(m.state.db).toBeGreaterThan(dbOf(0.5 / Math.SQRT2) - 1); // 5 attack constants: within 0.6 dB
    m.step(new Float64Array(480), 50);
    expect(m.state.db).toBeGreaterThan(-40); // 50 ms into a 300 ms release
  });

  it('holds a peak, then lets it fall at its rate', () => {
    const m = new Ballistics({ holdMs: 1000, fallDbPerS: 20, floorDb: -90 });
    m.step(frame(1), 16);
    const held = m.state.holdDb;
    m.step(new Float64Array(480), 900);
    expect(m.state.holdDb).toBe(held);
    m.step(new Float64Array(480), 600); // 500 ms past the hold
    expect(m.state.holdDb).toBeCloseTo(held - 10, 6);
  });

  it('counts clips at or over 0.999 after the gain, and forgets them on reset', () => {
    const m = new Ballistics();
    const x = new Float64Array([0.5, CLIP / 2, -0.6, 0.1]);
    m.step(x, 16, 2); // 1, 0.999, 1.2 and 0.2
    expect(m.state.clips).toBe(3);
    m.reset();
    expect(m.state.clips).toBe(0);
  });
});
