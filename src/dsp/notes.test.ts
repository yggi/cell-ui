import { describe, expect, it } from 'vitest';
import { eachVisible, indexNotes, noteAt, type NoteEvent } from './notes';

const NOTES: NoteEvent[] = [
  { start: 2, end: 3, pitch: 64 },
  { start: 0, end: 8, pitch: 48, velocity: 0.5 },
  { start: 1, end: 1.5, pitch: 60 },
  { start: 5, end: 6, pitch: 67 },
];
const seen = (ix: ReturnType<typeof indexNotes>, t0: number, t1: number, lo = 0, hi = 127) => {
  const out: number[] = [];
  eachVisible(ix, t0, t1, lo, hi, (i) => out.push(i));
  return out;
};

describe('a roll’s notes (#11)', () => {
  const ix = indexNotes(NOTES);
  it('finds the notes in a view by start, a long one begun before it too', () => {
    expect(ix.longest).toBe(8);
    expect(ix.end).toBe(8);
    expect(seen(ix, 4, 4.5)).toEqual([1]);
    expect(seen(ix, 2.5, 5)).toEqual([1, 0, 3]);
    expect(seen(ix, 0, 10, 60, 66)).toEqual([2, 0]);
    expect(seen(ix, 9, 10)).toEqual([]);
  });

  it('finds the note under a point within half a semitone, none between', () => {
    expect(noteAt(ix, 2.5, 64.3)).toBe(0);
    expect(noteAt(ix, 2.5, 63.4)).toBe(-1);
    expect(noteAt(ix, 3.5, 48)).toBe(1);
    expect(noteAt(ix, 3, 64)).toBe(-1);
  });

  it('culls 10,000 notes to a view’s in well under a millisecond', () => {
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const many: NoteEvent[] = Array.from({ length: 10000 }, (_, i) => {
      const start = i * 0.06 + r() * 0.05;
      return { start, end: start + 0.05 + r() * 0.4, pitch: 36 + Math.floor(r() * 48) };
    });
    const big = indexNotes(many);
    let total = 0;
    for (let k = 0; k < 200; k++) total += seen(big, 100 + k, 110 + k, 40, 80).length;
    expect(total).toBeGreaterThan(0);
    const t = performance.now();
    for (let k = 0; k < 200; k++) seen(big, 100 + k, 110 + k, 40, 80);
    expect((performance.now() - t) / 200).toBeLessThan(0.5);
  });
});
