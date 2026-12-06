import { describe, expect, it } from 'vitest';
import { HOLD_LOOKS, Held, LOOK_SAMPLES, lookPitch, tuningOf } from './tuning';

describe('the tuner’s reading (#12)', () => {
  it('reads a pitch against the nearest note at A4, or a target however far', () => {
    const t = tuningOf(442, 440);
    expect(t.midi).toBe(69);
    expect(t.cents).toBeCloseTo(7.85, 2);
    expect(tuningOf(440, 442).cents).toBeCloseTo(-7.85, 2);
    expect(tuningOf(261.63 * 2 ** (49 / 1200)).midi).toBe(60);
    expect(tuningOf(261.63 * 2 ** (51 / 1200)).midi).toBe(61);
    const far = tuningOf(440, 440, 64);
    expect(far.midi).toBe(64);
    expect(far.cents).toBeCloseTo(500, 6);
  });

  it('holds a note through six looks of silence, and lets it go at the seventh', () => {
    const h = new Held();
    expect(h.look({ hz: 440, clarity: 0.99 })).toEqual({ hz: 440, clarity: 0.99 });
    for (let i = 0; i < HOLD_LOOKS; i++) expect(h.look(undefined)?.hz).toBe(440);
    expect(h.look(undefined)).toBeNull();
  });

  it('reads a sine within 1 cent from A0 to C8, at 44.1 and 48 kHz, from a look’s samples', () => {
    for (const rate of [44100, 48000])
      for (let m = 21; m <= 108; m++) {
        // a little sharp of the note, so a reading of the note itself would be off
        const hz = 440 * 2 ** ((m - 69) / 12) * 2 ** (7 / 1200);
        const x = Float32Array.from({ length: LOOK_SAMPLES }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate + 0.3));
        const pitch = lookPitch(x, rate);
        expect(pitch, `${m} at ${rate}`).toBeDefined();
        const t = tuningOf(pitch!.hz);
        expect(t.midi, `${m} at ${rate}`).toBe(m);
        expect(Math.abs(t.cents - 7), `${m} at ${rate}`).toBeLessThan(1);
      }
  });
});
