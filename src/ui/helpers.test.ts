// Lifted from yggi/cell-universe src/ui/helpers.test.ts @ e55a156, without the time scale, which stays there.
import { describe, expect, it } from 'vitest';
import { shapesOf } from './glyphs';
import { nudgeOf, stepIndex } from './keys';
import { clamp, signed } from './num';
import { space } from './space';

describe('the ui layer’s helpers (decision 009)', () => {
  it('bounds and signs figures', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(signed(-2.5, 1)).toBe('−2.5');
    expect(signed(3)).toBe('+3');
    expect(signed(-0.01, 1)).toBe('0.0');
  });
  it('steps along a row, around its ends or not', () => {
    expect(stepIndex('ArrowRight', 2, 3)).toBe(0);
    expect(stepIndex('ArrowRight', 2, 3, { wrap: false })).toBe(2);
    expect(stepIndex('End', 0, 4)).toBe(3);
    expect(stepIndex('ArrowDown', 0, 4)).toBeUndefined();
    expect(stepIndex('ArrowDown', 0, 4, { axis: 'y' })).toBe(1);
    expect(stepIndex('ArrowUp', 0, 4, { axis: 'both' })).toBe(3);
    expect(stepIndex('ArrowRight', 0, 0)).toBeUndefined();
  });
  it('nudges a mark, or takes it away', () => {
    expect(nudgeOf({ key: 'ArrowLeft', shiftKey: true } as KeyboardEvent)).toEqual({ by: -1, big: true });
    expect(nudgeOf({ key: 'Delete', shiftKey: false } as KeyboardEvent)).toBe('remove');
    expect(nudgeOf({ key: 'a', shiftKey: false } as KeyboardEvent)).toBeUndefined();
  });
  it('spaces by the scale', () => {
    expect(space(undefined)).toBeUndefined();
    expect(space(0)).toBe('0');
    expect(space(4)).toBe('var(--cell-ui-space-4)');
  });
  it('reads a glyph’s notation', () => {
    expect(shapesOf('circle:12,12,6:fill|M5 12h14')).toEqual([
      { c: [12, 12, 6], fill: true },
      { d: 'M5 12h14', fill: false },
    ]);
  });
});
