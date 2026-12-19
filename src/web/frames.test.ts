import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

/** A frame stand-in: frames run when the test says, at the times it gives. Lifted from yggi/cell-studio src/audio/ticker.test.ts @ 09930ef. */
let pending: ((t: number) => void) | null = null;
let requests = 0;
const frameAt = async (t: number) => {
  const f = pending;
  pending = null;
  f?.(t);
  await Promise.resolve(); // (the views run in a microtask after the clock)
};

describe('the loop', () => {
  beforeEach(() => {
    vi.resetModules();
    pending = null;
    requests = 0;
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => ((pending = f), ++requests));
    vi.stubGlobal('document', { hidden: false });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('runs the clock first, then the views, each at its own interval', async () => {
    const { onFrames } = await import('./frames');
    const seen: string[] = [];
    onFrames(
      (t) => seen.push(`view ${t}`),
      () => 30,
    );
    onFrames(
      (t) => seen.push(`clock ${t}`),
      () => 0,
      'clock',
    );
    for (const t of [0, 16, 32, 48]) await frameAt(t);
    expect(seen).toEqual(['clock 0', 'view 0', 'clock 16', 'clock 32', 'view 32', 'clock 48']);
  });

  it('lets a view read what the clock wrote on the same frame', async () => {
    const { onFrames } = await import('./frames');
    let position = -1;
    const read: number[] = [];
    onFrames(() => read.push(position));
    onFrames(
      (t) => queueMicrotask(() => (position = t)),
      () => 0,
      'clock',
    ); // (a write whose effect flushes in a microtask)
    await frameAt(0);
    await frameAt(16);
    expect(read).toEqual([0, 16]);
  });

  it('asks for frames only while there are jobs, and skips a hidden page', async () => {
    const { onFrames } = await import('./frames');
    let runs = 0;
    const stop = onFrames(() => runs++);
    expect(requests).toBe(1);
    await frameAt(0);
    (document as { hidden: boolean }).hidden = true;
    await frameAt(16);
    (document as { hidden: boolean }).hidden = false;
    await frameAt(32);
    expect(runs).toBe(2);
    stop();
    await frameAt(48); // (the frame already asked for finds no jobs and asks for no more)
    expect(pending).toBeNull();
    onFrames(() => runs++);
    expect(pending).not.toBeNull();
  });

  it('spreads views that fall due together over frames, within a budget, taking turns; the clock outside it', async () => {
    const { onFrames } = await import('./frames');
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const seen: string[] = [];
    onFrames(
      () => ((now += 10), seen.push('clock')),
      () => 0,
      'clock',
    );
    // three views, 4 ms each: a 6 ms budget fits two a frame
    for (const name of ['a', 'b', 'c'])
      onFrames(
        () => ((now += 4), seen.push(name)),
        () => 30,
      );
    await frameAt(0);
    expect(seen).toEqual(['clock', 'a', 'b']);
    await frameAt(16); // c was left over: it goes first
    expect(seen).toEqual(['clock', 'a', 'b', 'clock', 'c']);
    await frameAt(32); // a and b are due again
    expect(seen).toEqual(['clock', 'a', 'b', 'clock', 'c', 'clock', 'a', 'b']);
  });

  it('keeps a clock on time while the views are held, and stretches only the views', async () => {
    const { onFrames, ladder, RUNGS } = await import('./frames');
    const seen = { clock: 0, view: 0 };
    onFrames(
      () => seen.clock++,
      () => 0,
      'clock',
    );
    onFrames(
      () => seen.view++,
      () => 0,
    );
    let t = 0;
    for (; ladder.rung < RUNGS.length - 1; t += 100) await frameAt(t); // frames 100 ms apart: down to held
    expect(ladder.stretch).toBe(2);
    const before = { ...seen };
    for (let k = 0; k < 10; k++, t += 100) await frameAt(t);
    expect(seen.clock - before.clock).toBe(10);
    expect(seen.view - before.view).toBe(0); // (its "held" mark was drawn on the way down)
  });

  it('keeps going when a job throws', async () => {
    const { onFrames } = await import('./frames');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let runs = 0;
    onFrames(() => {
      throw new Error('a view failed');
    });
    onFrames(
      () => {
        throw new Error('a clock failed');
      },
      () => 0,
      'clock',
    );
    onFrames(() => runs++);
    await frameAt(0);
    await frameAt(16);
    expect(runs).toBe(2);
    expect(err).toHaveBeenCalledTimes(4);
  });

  it('adds no more than 0.1 ms a frame to the loop for a clock job (#48)', async () => {
    const { onFrames } = await import('./frames');
    onFrames(() => {});
    const FRAMES = 5000;
    const loop = async (from: number) => {
      const t0 = performance.now();
      for (let k = 0; k < FRAMES; k++) await frameAt(from + k * 16.7);
      return (performance.now() - t0) / FRAMES;
    };
    await loop(0); // (warm)
    const without = await loop(1e6);
    const stop = onFrames(
      () => {},
      () => 0,
      'clock',
    );
    const withClock = await loop(2e6);
    stop();
    expect(withClock - without).toBeLessThan(0.1);
  });
});
