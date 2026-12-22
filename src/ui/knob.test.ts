import { describe, expect, it } from 'vitest';
import { DETENT, knobArc, knobAt, knobKey } from './knob';

describe('a knob that centres and a knob that chooses (decision 023)', () => {
  it('sticks at its centre while dragged near it, and only then', () => {
    expect(knobAt(0.5 + DETENT / 2, { centre: 0.5 }, true)).toBe(0.5);
    expect(knobAt(0.5 + DETENT / 2, { centre: 0.5 })).toBeCloseTo(0.5 + DETENT / 2);
    expect(knobAt(0.6, { centre: 0.5 }, true)).toBe(0.6);
    expect(knobAt(1.4, { centre: 0.5 }, true)).toBe(1);
  });
  it('takes its nearest stop', () => {
    expect(knobAt(0.4, { stops: 3 })).toBe(0.5);
    expect(knobAt(0.2, { stops: 3 })).toBe(0);
    expect(knobAt(0.9, { stops: 5 })).toBe(1);
  });
  it('moves a stop a key', () => {
    expect(knobKey('ArrowRight', 0.5, { stops: 3 })).toBe(1);
    expect(knobKey('ArrowRight', 1, { stops: 3 })).toBe(1);
    expect(knobKey('ArrowDown', 0.5, { stops: 3 })).toBe(0);
    expect(knobKey('End', 0, { stops: 4 })).toBe(1);
    expect(knobKey('x', 0, { stops: 4 })).toBeUndefined();
    expect(knobKey('ArrowUp', 0)).toBeCloseTo(1 / 127);
  });
  it('draws its arc from its centre', () => {
    expect(knobArc(0.2, 0.5)).toEqual({ from: 0.2, length: 0.3 });
    expect(knobArc(0.8, 0.5).from).toBe(0.5);
    expect(knobArc(0.7)).toEqual({ from: 0, length: 0.7 });
  });
});
