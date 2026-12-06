import { describe, expect, it } from 'vitest';
import { chromaticRows, isBlack, keysAcross, keysDown, noteName, roveTo } from './place';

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
