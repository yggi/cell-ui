import { describe, expect, it } from 'vitest';
import { Ladder, RUNGS } from './frames';

/** Frames `ms` apart for `seconds`, through the ladder; the rungs it passes. */
function run(ladder: Ladder, from: number, seconds: number, ms: number): number[] {
  const seen: number[] = [];
  for (let t = from; t < from + seconds * 1000; t += ms) seen.push(ladder.frame(t));
  return seen;
}

describe('the ladder', () => {
  it('stays on the first rung at 60 frames a second', () => {
    const l = new Ladder();
    expect(new Set(run(l, 1, 10, 16.7))).toEqual(new Set([0]));
  });

  it('steps down one rung a second under a load of 60 ms a frame, to held', () => {
    const l = new Ladder();
    const seen = run(l, 1, 8, 60);
    expect(Math.max(...seen)).toBe(RUNGS.length - 1);
    // never two rungs at once
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]! - seen[i - 1]!)).toBeLessThanOrEqual(1);
  });

  it('comes back up once the load goes', () => {
    const l = new Ladder();
    run(l, 1, 8, 60);
    const seen = run(l, 8001, 10, 16.7);
    expect(seen.at(-1)).toBe(0);
  });

  it('holds its rung between 26 and 45 ms a frame', () => {
    const l = new Ladder();
    run(l, 1, 3, 60);
    run(l, 3001, 2, 35); // the average settles
    const at = l.rung;
    expect(at).toBeGreaterThan(0);
    expect(new Set(run(l, 5001, 5, 35))).toEqual(new Set([at]));
  });

  it('counts a hidden page’s gap as no frame time', () => {
    const l = new Ladder();
    run(l, 1, 2, 16.7);
    l.pause();
    l.frame(60_000);
    expect(l.ema).toBeLessThan(20);
  });
});
