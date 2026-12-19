// Adapted from yggi/cell-studio src/audio/ticker.ts @ c9da3f3: one requestAnimationFrame for every view, a 6 ms
// budget a frame, views falling due together spread over frames, nothing while the page is hidden. Its load scale
// becomes decision 004's ladder: four rungs stepped one a second, down past 45 ms a frame and up under 26. Its two
// phases stay (#48): a clock's jobs run first, the views' in a microtask after, so a view reads the frame's position.

/** How long the views may take in one frame (ms) before the rest wait for the next; at least one runs. */
export const BUDGET = 6;

/** Decision 004's rungs: 0 is everything; each one takes something more away. */
export const RUNGS = ['full', 'half rate', 'DPR 1 and fewer points', 'no bloom or glass', 'held'] as const;

/** The ladder's state, stepped by frame times: pure, so a test can drive it with any load. */
export class Ladder {
  rung = 0;
  /** The frame time's moving average, ms. */
  ema = 16.7;
  private last = 0;
  private decided = 0;
  constructor(
    readonly down = 45,
    readonly up = 26,
    readonly every = 1000,
  ) {}

  /** A frame at `t` (ms); returns the rung. */
  frame(t: number): number {
    if (this.last) this.ema += (Math.min(250, t - this.last) - this.ema) * 0.1;
    this.last = t;
    if (t - this.decided < this.every) return this.rung;
    this.decided = t;
    if (this.ema > this.down) this.rung = Math.min(RUNGS.length - 1, this.rung + 1);
    else if (this.ema < this.up) this.rung = Math.max(0, this.rung - 1);
    return this.rung;
  }

  /** What the loop multiplies a view's interval by on this rung: 1, or 2 from the first rung down. */
  get stretch(): number {
    return this.rung >= 1 ? 2 : 1;
  }

  /** The page was hidden: the gap is no frame time. */
  pause(): void {
    this.last = 0;
  }
}

export const ladder = new Ladder();

interface Job {
  readonly run: (t: number, dt: number, rung: number) => void;
  readonly every: () => number;
  last: number;
  done: boolean;
  /** It has drawn its "held" mark for this stretch on the top rung. */
  held: boolean;
}

/**
 * `'clock'`: runs first on each frame it is due (a transport's position), on no rung and outside the budget, as
 * playback is (decision 004); `'view'`: after it, in a microtask, once the flush the clock's write set going has run.
 */
export type Phase = 'clock' | 'view';

let jobs: Job[] = [];
let clocks: Job[] = [];
let raf = 0;
let turn = 0;

/**
 * Run `run(t, dt, rung)` on the frame at most every `every()` ms (a view's doubled on the ladder's first rung and past
 * it); `dt` is the time since this job last ran. Returns how to stop.
 */
export function onFrames(run: (t: number, dt: number, rung: number) => void, every: () => number = () => 0, phase: Phase = 'view'): () => void {
  const job: Job = { run, every, last: -Infinity, done: false, held: false };
  if (phase === 'clock') clocks.push(job);
  else jobs.push(job);
  if (!raf && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(frame);
  return () => {
    job.done = true;
    if (phase === 'clock') clocks = clocks.filter((j) => j !== job);
    else jobs = jobs.filter((j) => j !== job);
  };
}

function frame(t: number): void {
  if (jobs.length + clocks.length === 0) {
    raf = 0;
    return;
  }
  raf = requestAnimationFrame(frame);
  if (document.hidden) {
    ladder.pause();
    return;
  }
  const rung = ladder.frame(t);
  for (const job of clocks) {
    if (job.done || t - job.last < job.every()) continue;
    const dt = job.last === -Infinity ? 0 : t - job.last;
    job.last = t;
    try {
      job.run(t, dt, rung);
    } catch (e) {
      console.error(e); // a clock failing stops neither the views nor the loop
    }
  }
  // (a microtask: it runs after the flush the clock's write queued, so the views see this frame's position)
  if (jobs.length) queueMicrotask(() => views(t, rung));
}

function views(t: number, rung: number): void {
  if (rung >= RUNGS.length - 1) {
    // Held: each view draws once more, its "held" mark, then waits for the ladder to come down.
    for (const job of jobs) if (!job.held && !job.done) ((job.held = true), job.run(t, t - job.last, rung));
    return;
  }
  for (const job of jobs) job.held = false;
  const n = jobs.length;
  const start = turn % Math.max(1, n);
  const began = performance.now();
  let ran = 0;
  for (let k = 0; k < n; k++) {
    const job = jobs[(start + k) % n]!;
    const every = job.every() * ladder.stretch;
    if (job.done || t - job.last < every) continue;
    if (ran > 0 && performance.now() - began > BUDGET) {
      turn = start + k;
      return;
    }
    const dt = job.last === -Infinity ? 0 : t - job.last;
    job.last = t;
    ran++;
    try {
      job.run(t, dt, rung);
    } catch (e) {
      console.error(e); // one view failing stops neither the others nor the loop
    }
  }
  turn = start;
}

/** Whether `el` is on screen, kept current by one IntersectionObserver; returns the flag's reader and how to stop. */
export function onScreen(el: Element): { visible: () => boolean; stop: () => void } {
  let visible = true;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) visible = e.isIntersecting;
  });
  io.observe(el);
  return { visible: () => visible, stop: () => io.disconnect() };
}

/** A moving average of how long `fn` takes, ms: what the demo shows under each view. */
export function timed<A extends unknown[]>(fn: (...args: A) => void): { run: (...args: A) => void; ms: () => number } {
  let avg = 0;
  return {
    run: (...args) => {
      const t0 = performance.now();
      fn(...args);
      avg += (performance.now() - t0 - avg) * 0.05;
    },
    ms: () => avg,
  };
}
