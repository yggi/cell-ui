import { describe, expect, it } from 'vitest';
import { EDGE, beyond, dotIn, evenRows, laneRows, markPoints, noteRect, rollAt, rollLayout, rowsOfKeys, timeAt, SHAPE_MIN } from './roll';

describe('a roll’s layout (#56)', () => {
  // a keyboard's places, in percent, as `keysAcross` gives them: C wide, C♯ narrow over the seam, D wide
  const keys = [
    { note: 60, black: false, at: 0, size: 50 },
    { note: 62, black: false, at: 50, size: 50 },
    { note: 61, black: true, at: 35, size: 30 },
  ];

  it('places a falling roll’s columns over the keys, a black key’s narrower one over the seam', () => {
    const l = rollLayout('down', [0, 4], rowsOfKeys(keys));
    // 4 s shown on 200 × 100 px: the latest at the top
    expect(noteRect(l, { start: 1, end: 2, pitch: 60 }, 200, 100)).toEqual({ x: 0, y: 50, w: 100, h: 25 });
    expect(noteRect(l, { start: 1, end: 2, pitch: 61 }, 200, 100)).toEqual({ x: 70, y: 50, w: 60, h: 25 });
    expect(noteRect(l, { start: 3, end: 9, pitch: 62 }, 200, 100)).toEqual({ x: 100, y: 0, w: 100, h: 25 }); // cut at the view's end
    expect(noteRect(l, { start: 1, end: 2, pitch: 64 }, 200, 100)).toBeUndefined(); // no key, no column
    expect(noteRect(l, { start: 5, end: 6, pitch: 60 }, 200, 100)).toBeUndefined(); // outside the view
  });

  it('draws a note beyond the keys as a thin mark at the edge it is beyond, the high side where the highest key is', () => {
    // a falling roll, C4 to D4 left to right: B3 below them at the left edge, E4 above at the right; C♯… none between
    const l = rollLayout('down', [0, 4], rowsOfKeys([keys[0]!, keys[1]!]), EDGE);
    expect(beyond(l, 64)).toBe('above');
    expect(beyond(l, 59)).toBe('below');
    expect(beyond(l, 61)).toBeUndefined();
    expect(noteRect(l, { start: 1, end: 2, pitch: 64 }, 200, 100)).toEqual({ x: 195, y: 50, w: 5, h: 25 });
    expect(noteRect(l, { start: 1, end: 2, pitch: 59 }, 200, 100)).toEqual({ x: 0, y: 50, w: 5, h: 25 });
    expect(noteRect(l, { start: 1, end: 2, pitch: 61 }, 200, 100)).toBeUndefined(); // between the keys: a key the scale left out
    // across, the highest row at the top: above at the top edge; a drum lane past 127 is no pitch row
    const a = rollLayout(
      'across',
      [0, 10],
      laneRows([
        { rows: [72, 71, 70], share: 3 },
        { rows: [1000], share: 1 },
      ]),
      0.1,
    );
    expect(noteRect(a, { start: 0, end: 1, pitch: 80 }, 100, 100)).toEqual({ x: 0, y: 0, w: 10, h: 10 });
    expect(noteRect(a, { start: 0, end: 1, pitch: 40 }, 100, 100)?.y).toBeCloseTo(90);
    expect(noteRect(a, { start: 0, end: 1, pitch: 1001 }, 100, 100)).toBeUndefined();
    // no edge given: nothing beyond is drawn
    expect(noteRect(rollLayout('down', [0, 4], rowsOfKeys(keys)), { start: 1, end: 2, pitch: 64 }, 200, 100)).toBeUndefined();
  });

  it('lays an across roll’s rows down its side, time to the right, and insets a note by the gap', () => {
    const l = rollLayout('across', [0, 10], evenRows([72, 71, 70, 69]));
    expect(noteRect(l, { start: 2, end: 5, pitch: 70 }, 1000, 400)).toEqual({ x: 200, y: 200, w: 300, h: 100 });
    expect(noteRect(l, { start: 2, end: 5, pitch: 70 }, 1000, 400, 2)).toEqual({ x: 200, y: 201, w: 300, h: 98 });
    expect(timeAt(l, 5, 1000, 400)).toBe(500);
  });

  it('maps a point back to its time and row through the same layout, a black key over the white under it', () => {
    const l = rollLayout('down', [0, 4], rowsOfKeys(keys));
    expect(rollAt(l, 80, 50, 200, 100)).toEqual({ time: 2, row: 61 });
    expect(rollAt(l, 20, 75, 200, 100)).toEqual({ time: 1, row: 60 });
    for (const n of [
      { start: 0.5, end: 1.5, pitch: 60 },
      { start: 2, end: 3, pitch: 62 },
      { start: 1, end: 3.5, pitch: 61 },
    ]) {
      const r = noteRect(l, n, 200, 100)!;
      const hit = rollAt(l, r.x + r.w / 2, r.y + r.h / 2, 200, 100);
      expect(hit.row).toBe(n.pitch);
      expect(hit.time).toBeCloseTo((n.start + n.end) / 2, 9);
    }
  });

  it('stacks lanes by their shares, each lane’s rows equal: the band’s pitches over a strip of three drum rows', () => {
    const pitches = Array.from({ length: 24 }, (_, i) => 72 - i);
    const rows = laneRows([
      { rows: pitches, share: 5 },
      { rows: [1002, 1001, 1000], share: 1 },
    ]);
    expect(rows).toHaveLength(27);
    expect(rows[0]).toEqual({ row: 72, at: 0, size: 5 / 6 / 24 });
    expect(rows[24]!.at).toBeCloseTo(5 / 6, 12);
    expect(rows[26]!.at + rows[26]!.size).toBeCloseTo(1, 12);
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.at).toBeCloseTo(rows[i - 1]!.at + rows[i - 1]!.size, 12);
  });

  it('points a chevron the way time runs, keeps a square the row’s side at the start, and falls back to a block when small', () => {
    const across = markPoints('chevron', { x: 0, y: 0, w: 40, h: 10 }, 'across');
    expect(Math.max(...across.filter((_, i) => i % 2 === 0))).toBe(40);
    expect(across.slice(4, 6)).toEqual([40, 5]); // the tip, at the end, in the row's middle
    const falling = markPoints('chevron', { x: 0, y: 0, w: 10, h: 40 }, 'down');
    expect(falling.slice(8, 10)).toEqual([5, 40]); // the tip at the foot, where it meets the keys
    expect(markPoints('square', { x: 10, y: 0, w: 50, h: 8 }, 'across')).toEqual([10, 0, 18, 0, 18, 8, 10, 8]);
    expect(markPoints('square', { x: 0, y: 10, w: 8, h: 50 }, 'down')).toEqual([0, 52, 8, 52, 8, 60, 0, 60]);
    const small = { x: 0, y: 0, w: 30, h: SHAPE_MIN - 1 };
    expect(markPoints('chevron', small, 'across')).toEqual(markPoints('block', small, 'across'));
  });
});
