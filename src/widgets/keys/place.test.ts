import { describe, expect, it } from 'vitest';
import { chromaticRows, fitSpan, isBlack, keyboardLayout, keysAcross, keysDown, noteName, roveTo, shiftSpan, spanOf, whitesIn } from './place';

describe('where keys sit (#10)', () => {
  it('takes a playing keyboard’s keys from webmidi’s layout, as it gives them', () => {
    // (keyboardLayout(60, 62) of @yggi/webmidi/core v0.18.0, read)
    const layout = [
      { note: 60, black: false, left: 0, width: 50 },
      { note: 61, black: true, left: 35, width: 30 },
      { note: 62, black: false, left: 50, width: 50 },
    ];
    expect(keysAcross(layout)).toEqual([
      { note: 60, black: false, at: 0, size: 50 },
      { note: 61, black: true, at: 35, size: 30 },
      { note: 62, black: false, at: 50, size: 50 },
    ]);
  });

  it('gives a roll a key an equal row, the highest at the top, every C the first of its lap', () => {
    const rows = chromaticRows(59, 62);
    expect(rows.map((r) => r.note)).toEqual([62, 61, 60, 59]);
    expect(rows.map((r) => !!r.black)).toEqual([false, true, false, false]);
    expect(rows.filter((r) => r.first).map((r) => r.note)).toEqual([60]);
    const keys = keysDown(rows);
    expect(keys.map((k) => [k.at, k.size])).toEqual([
      [0, 25],
      [25, 25],
      [50, 25],
      [75, 25],
    ]);
    expect(
      keysDown([
        { note: 0, label: 'I', first: true },
        { note: -1, label: 'vii' },
      ]),
    ).toEqual([
      { note: 0, black: false, at: 0, size: 50, label: 'I', first: true },
      { note: -1, black: false, at: 50, size: 50, label: 'vii' },
    ]);
  });

  it('names every MIDI note with sharps, middle C C4, and knows its black keys', () => {
    expect([0, 60, 61, 69, 127].map(noteName)).toEqual(['C-1', 'C4', 'C♯4', 'A4', 'G9']);
    expect(Array.from({ length: 12 }, (_, i) => isBlack(i))).toEqual([false, true, false, true, false, false, true, false, true, false, true, false]);
    expect(isBlack(-1)).toBe(false);
  });

  it('moves a roving tab stop one along with the arrows, to the ends with Home and End (lifted with its test)', () => {
    const keys = [60, 61, 62, 63, 64];
    expect(roveTo(keys, 62, 'ArrowRight')).toBe(63);
    expect(roveTo(keys, 62, 'ArrowLeft')).toBe(61);
    expect(roveTo(keys, 62, 'ArrowDown')).toBe(63);
    expect(roveTo(keys, 62, 'ArrowUp')).toBe(61);
    expect(roveTo(keys, 62, 'Home')).toBe(60);
    expect(roveTo(keys, 62, 'End')).toBe(64);
    expect(roveTo(keys, 64, 'ArrowRight')).toBe(64);
    expect(roveTo(keys, 60, 'ArrowLeft')).toBe(60);
    expect(roveTo(keys, 62, ' ')).toBeNull();
    expect(roveTo(keys, 70, 'ArrowRight')).toBeNull();
  });
});

describe('a span of keys (decision 011, lifted from yggi/cell-universe src/ui/keyboard.test.ts @ d3fd386)', () => {
  it('lays out 88 keys, 52 white, each black straddling the line after its white', () => {
    const keys = keyboardLayout(21, 108);
    expect(keys).toHaveLength(88);
    expect(keys.filter((k) => !k.black)).toHaveLength(52);
    const cs = keys.find((k) => k.note === 61)!;
    const c = keys.find((k) => k.note === 60)!;
    expect(cs.left).toBeCloseTo(c.left + c.width - c.width * 0.3);
    expect(Math.max(...keys.map((k) => k.left + k.width))).toBeCloseTo(100);
  });
  it('shows the whole span where its keys fit, else whole octaves about its middle', () => {
    const two = { low: 48, high: 72 };
    expect(whitesIn(48, 72)).toBe(15);
    expect(fitSpan(two, 15 * 28)).toEqual(two);
    expect(fitSpan(two, 15 * 28 - 1)).toEqual({ low: 60, high: 72 });
    const one = fitSpan(two, 300, 44);
    expect(one.high - one.low).toBe(12);
    expect(one.low % 12).toBe(0);
    expect(fitSpan({ low: 0, high: 127 }, 10, 44)).toEqual({ low: 60, high: 72 });
  });
  it('moves by octaves inside MIDI’s notes, else stays', () => {
    expect(shiftSpan({ low: 48, high: 72 }, 1)).toEqual({ low: 60, high: 84 });
    const top = { low: 108, high: 120 };
    expect(shiftSpan(top, 1)).toBe(top);
    expect(shiftSpan({ low: 0, high: 12 }, -1)).toEqual({ low: 0, high: 12 });
  });
  it('a span of 1 to 8 octaves from an octave’s C', () => {
    expect(spanOf(3, 2)).toEqual({ low: 48, high: 72 });
    expect(spanOf(3, 20)).toEqual({ low: 24, high: 120 });
    expect(spanOf(-5, 1)).toEqual({ low: 0, high: 12 });
  });
});
