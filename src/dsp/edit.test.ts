import { describe, expect, it } from 'vitest';
import { place, type Placed } from './axis';
import { STEP, edgeMoved, keyStep, markerMoved, markerPlaced, markerRemoved, pixelOf, stepped, valueAtPixel } from './edit';

// A take's view zoomed into 2.5–4 s, and a spectrum's log axis from 20 Hz to 20 kHz.
const AXES: Record<string, Placed> = {
  linear: place({ dim: 'time', unit: 's' }, [2.5, 4]),
  log: place({ dim: 'frequency', unit: 'Hz', log: true }, [20, 20000]),
};

describe('a pointer read back as a value', () => {
  for (const [name, p] of Object.entries(AXES))
    it(`lands within 1 CSS px of the pointer on a ${name} axis, every pixel of three widths`, () => {
      for (const width of [97, 640, 2560]) {
        let worst = 0;
        for (let px = 0; px <= width; px += 0.5) worst = Math.max(worst, Math.abs(pixelOf(p, valueAtPixel(p, px, width), width) - px));
        expect(worst).toBeLessThan(1e-6);
      }
    });

  it('clamps a pointer outside the box to the view', () => {
    const p = AXES.linear!;
    expect(valueAtPixel(p, -40, 400)).toBe(2.5);
    expect(valueAtPixel(p, 900, 400)).toBe(4);
    expect(valueAtPixel(p, 10, 0)).toBe(2.5);
  });
});

describe('a key moves a handle a fraction of the view', () => {
  it('names the arrows, small and large, and ignores other keys', () => {
    expect(keyStep('ArrowRight', false)).toBe(STEP.small);
    expect(keyStep('ArrowLeft', true)).toBe(-STEP.large);
    expect(keyStep('ArrowUp', false)).toBe(STEP.small);
    expect(keyStep('a', false)).toBeUndefined();
  });

  it('as far on a log axis as on a linear one', () => {
    const lin = AXES.linear!;
    expect(stepped(lin, 3, STEP.small)).toBeCloseTo(3.015, 9);
    const log = AXES.log!;
    // a tenth of three decades is 0.3 of a decade: 1 kHz to 1995 Hz
    expect(stepped(log, 1000, STEP.large)).toBeCloseTo(1000 * 10 ** 0.3, 6);
  });
});

describe('a region', () => {
  it('moves one edge, stopping at the other', () => {
    expect(edgeMoved([1, 3], 0, 2)).toEqual([2, 3]);
    expect(edgeMoved([1, 3], 0, 5)).toEqual([3, 3]);
    expect(edgeMoved([1, 3], 1, 0)).toEqual([1, 1]);
  });

  it('keeps both edges within its bounds', () => {
    expect(edgeMoved([1, 3], 0, -2, [0, 10])).toEqual([0, 3]);
    expect(edgeMoved([1, 3], 1, 12, [0, 10])).toEqual([1, 10]);
  });
});

describe('markers', () => {
  it('move, stay sorted, and say where the moved one went', () => {
    expect(markerMoved([1, 2, 3], 0, 2.5)).toEqual({ at: [2, 2.5, 3], index: 1 });
    expect(markerMoved([1, 2, 3], 2, 9, [0, 4])).toEqual({ at: [1, 2, 4], index: 2 });
  });

  it('are placed only strictly inside their bounds', () => {
    expect(markerPlaced([2], 1, [0, 4])).toEqual([1, 2]);
    expect(markerPlaced([2], 0, [0, 4])).toBeUndefined();
    expect(markerPlaced([2], 5, [0, 4])).toBeUndefined();
  });

  it('are removed by index', () => {
    expect(markerRemoved([1, 2, 3], 1)).toEqual([1, 3]);
  });
});
