import { describe, expect, it } from 'vitest';
import { outSide, playedBy, sidesOf, soundingAt } from './through';

describe('notes through a surface (#63)', () => {
  const asked = [
    { start: 0, end: 1, pitch: 60 },
    { start: 1, end: 2, pitch: 62 },
  ];
  const played = [{ start: 0.05, end: 0.9, pitch: 60 }];

  it('draws the sides given notes, both when the in side is carried through, or those asked', () => {
    expect(sidesOf(asked, [], false)).toBe('in');
    expect(sidesOf([], played, false)).toBe('out');
    expect(sidesOf(asked, played, false)).toBe('both');
    expect(sidesOf(asked, [], true)).toBe('both');
    expect(sidesOf(asked, played, false, 'in')).toBe('in');
  });

  it('carries what was asked through, as ghosts under what was played', () => {
    expect(outSide(asked, played, false)).toBe(played);
    const out = outSide(asked, played, true);
    expect(out.map((n) => [n.pitch, !!n.ghost])).toEqual([
      [60, true],
      [62, true],
      [60, false],
    ]);
  });

  it('lights what sounds at the time heard, never a ghost', () => {
    expect([...soundingAt(asked, 1)]).toEqual([62]);
    expect([...soundingAt(outSide(asked, [], true), 0.5)]).toEqual([]);
    expect([...soundingAt(played, 0.95)]).toEqual([]);
  });

  it('fills an out side as it is played: begun notes, one sounding cut at the time', () => {
    expect(playedBy(asked, 1.5)).toEqual([asked[0], { start: 1, end: 1.5, pitch: 62 }]);
    expect(playedBy(asked, -1)).toEqual([]);
  });
});
