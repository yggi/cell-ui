import { describe, expect, it } from 'vitest';
import { noise, sine, sum } from './signals';
import { triggerAt } from './trigger';

const RATE = 48000;
const period = RATE / 1000;

describe('triggerAt', () => {
  it('finds a rising zero crossing to a fraction of a sample, after the signal armed below', () => {
    // A 1 kHz sine starting a quarter period in (at its peak): it falls, arms, and rises through 0 at 3/4 period.
    const x = sine(1000, 480, RATE, { phase: Math.PI / 2 });
    expect(triggerAt(x)).toBeCloseTo(0.75 * period, 3);
  });

  it('finds the falling crossing when asked', () => {
    const x = sine(1000, 480, RATE);
    expect(triggerAt(x, { slope: 'falling' })).toBeCloseTo(0.5 * period, 3);
  });

  it('finds nothing in a flat line or silence', () => {
    expect(triggerAt(new Float64Array(480))).toBe(-1);
    expect(triggerAt(new Float64Array(480).fill(0.5))).toBe(-1);
  });

  it('never fires on noise smaller than its hysteresis', () => {
    expect(triggerAt(noise(4800, 7, 0.01))).toBe(-1);
  });

  it('finds the crossing of a sine riding a DC offset at the auto level', () => {
    const x = sine(1000, 480, RATE, { phase: Math.PI / 2 }).map((v) => v + 0.3);
    expect(triggerAt(x, { level: 'auto' })).toBeCloseTo(0.75 * period, 1);
  });

  it('holds still within a hundredth of a period with noise 40 dB down', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const x = sum([sine(1000, 480, RATE, { phase: Math.PI / 2, amplitude: 0.5 }), noise(480, seed, 0.005)]);
      expect(Math.abs(triggerAt(x) - 0.75 * period)).toBeLessThan(period / 100);
    }
  });

  it('looks only between from and to', () => {
    const x = sine(1000, 480, RATE);
    expect(triggerAt(x, { from: 100 })).toBeCloseTo(3 * period, 3);
    expect(triggerAt(x, { to: 40 })).toBe(-1);
  });
});
