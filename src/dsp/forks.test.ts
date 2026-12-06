// Quintenzirkel's harmonograph suites, ported as the reference (yggi/cell-ui#8): adapted from yggi/quintenzirkel
// tests/view-harmonograph-forks.js, -ratios.js and -continuity.js @ 5166260. There they read the figure off a
// stubbed canvas in jsdom; here they read the points the forks write, in the frame's units, where Quintenzirkel's
// reference swing R is FRAME. Each run starts from fresh forks, so no run inherits the last one's ring.
import { describe, expect, it } from 'vitest';
import { FORKS_CATCH_UP, FRAME, Forks, drift, forkAbove, justRatio, qOf, type ForkOptions } from './forks';

const SR = 48000;
const FPS = 60;
const C = 261.63;
const G = 392.0;
const E = 329.63;
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

type Tone = ((t: number) => number) | null;

/** A run of the forks frame by frame, the signal ending at each frame's "now", as an analyser hands it. */
class Run {
  forks = new Forks();
  clock = 0;
  out = new Float32Array(2048);
  constructor(public o: ForkOptions) {}
  /** One frame `dt` seconds on; the figure's points that frame. */
  frame(tone: Tone, dt = 1 / FPS): number[][] {
    this.clock += dt;
    const n = Math.round(SR * dt);
    const sig = new Float32Array(n);
    if (tone) for (let i = 0; i < n; i++) sig[i] = tone(this.clock - (n - 1 - i) / SR);
    const count = this.forks.run(tone ? sig : undefined, dt * 1000, this.o, this.out);
    const pts: number[][] = [];
    for (let i = 0; i < count; i++) pts.push([this.out[i * 2]!, this.out[i * 2 + 1]!]);
    return pts;
  }
  /** `secs` of frames; the last 600 points. */
  for(tone: Tone, secs: number): number[][] {
    let all: number[][] = [];
    for (let i = 0; i < Math.round(secs * FPS); i++) all = all.concat(this.frame(tone));
    return all.slice(-600);
  }
}

/** The widest swing either way, in Quintenzirkel's units: the reference swing R is 1. */
const swing = (pts: number[][]): [number, number] => [Math.max(...pts.map((p) => Math.abs(p[0]!))) / FRAME, Math.max(...pts.map((p) => Math.abs(p[1]!))) / FRAME];

const sine = (f: number, a: number) => (t: number) => a * Math.sin(2 * Math.PI * f * t);

describe('the forks ring on their own note and reject the next one (view-harmonograph-forks)', () => {
  const at = (q: number): ForkOptions => ({ fx: C, fy: G, q, sampleRate: SR });

  it('a fork answers its own note far louder than a fifth away, at every Q', () => {
    for (const res of [10, 52, 92]) {
      const own = swing(new Run(at(qOf(res))).for(sine(C, 0.3), 1.2))[0];
      const next = swing(new Run(at(qOf(res))).for(sine(G, 0.3), 1.2))[0];
      expect(own / Math.max(next, 1e-4), `resonance ${res}`).toBeGreaterThan(3);
    }
  });

  it('detuning a fork walks it off the drive, continuously', () => {
    const swings = [0, 3, 12].map((cents) => swing(new Run({ fx: C, fy: forkAbove(C, [1, 1], cents), q: qOf(52), sampleRate: SR }).for(sine(C, 0.3), 1.2))[1]);
    expect(swings[1]).toBeLessThan(swings[0]!);
    expect(swings[2]).toBeLessThan(swings[1]!);
  });

  it('and rings on after silence, decaying', () => {
    const run = new Run(at(qOf(92)));
    run.for(sine(C, 0.3), 0.5);
    const ring = [0.1, 0.4, 1.0].map((after, i, all) => swing(run.for(null, after - (all[i - 1] ?? 0)).slice(-200))[0]);
    expect(ring[0]).toBeGreaterThan(0.1);
    expect(ring[1]).toBeLessThan(ring[0]!);
    expect(ring[2]).toBeLessThan(ring[1]!);
  });

  it('every run draws a figure, silence included: the ember', () => {
    const pts = new Run(at(qOf(52))).for(null, 1.2);
    expect(pts.length).toBeGreaterThan(100);
    expect(Math.max(...swing(pts))).toBeGreaterThan(0);
  });
});

describe('each interval turns the figure its own ratio names (view-harmonograph-ratios)', () => {
  // The forks on the interval's two notes, driven by both: y crosses its mid-line `ratio` times for each x crossing.
  const cross = (a: number[]) => a.reduce((n, v, i) => n + (i && a[i - 1]! * v < 0 ? 1 : 0), 0);
  for (const [name, semis, want] of [
    ['octave', 12, 2],
    ['fifth', 7, 1.5],
    ['major third', 4, 1.25],
    ['whole step', 2, 1.125],
  ] as const)
    it(`a ${name} turns ${want}`, () => {
      const fx = midiHz(60);
      const fy = midiHz(60 + semis);
      const run = new Run({ fx, fy, q: qOf(52), sampleRate: SR });
      const tone = (t: number) => 0.2 * (Math.sin(2 * Math.PI * fx * t) + Math.sin(2 * Math.PI * fy * t));
      run.for(tone, 1);
      let pts: number[][] = [];
      for (let i = 0; i < 40; i++) pts = pts.concat(run.frame(tone));
      // a crossing count is a whole number: a twentieth is as close as it can tell
      expect(Math.abs(cross(pts.map((p) => p[1]!)) / Math.max(1, cross(pts.map((p) => p[0]!))) - want)).toBeLessThanOrEqual(0.05);
    });
});

describe('the trace never restarts (view-harmonograph-continuity)', () => {
  // Quintenzirkel's bound is 20 px on a figure whose R is 73 px (170 × 0.43): 0.27 of R between frames.
  const extent = (pts: number[][]) =>
    Math.max(Math.max(...pts.map((p) => p[0]!)) - Math.min(...pts.map((p) => p[0]!)), Math.max(...pts.map((p) => p[1]!)) - Math.min(...pts.map((p) => p[1]!))) / FRAME;

  it('a strum lands in a figure already drawn without snapping it', () => {
    const fx = midiHz(60);
    const fy = midiHz(67);
    const run = new Run({ fx, fy, q: qOf(52), sampleRate: SR });
    // A chord struck, held, struck again at frames 10 and 22: a fresh attack, its phase restarting.
    let struck = 0;
    const tone = (t: number) => {
      const u = t - struck;
      return 0.2 * Math.exp(-u / 1.5) * (Math.sin(2 * Math.PI * fx * u) + Math.sin(2 * Math.PI * fy * u));
    };
    for (let i = 0; i < 15; i++) run.frame(tone, 0.033);
    const sizes: number[] = [];
    for (let i = 0; i < 40; i++) {
      if (i === 10 || i === 22) struck = run.clock;
      sizes.push(extent(run.frame(tone, 0.033)));
    }
    const sorted = [...sizes].sort((a, b) => a - b);
    expect(sorted[sizes.length >> 1]).toBeGreaterThan(20 / 73);
    const worst = Math.max(...sizes.slice(1).map((s, i) => Math.abs(s - sizes[i]!)));
    expect(worst).toBeLessThan(20 / 73);
  });

  it('a gap past the catch-up starts the forks again, once', () => {
    const run = new Run({ fx: C, fy: G, q: qOf(52), sampleRate: SR });
    run.for(sine(C, 0.3), 0.5);
    run.frame(sine(C, 0.3), (FORKS_CATCH_UP + 50) / 1000);
    expect(run.forks.restarted).toBe(true);
    run.frame(sine(C, 0.3));
    expect(run.forks.restarted).toBe(false);
  });
});

describe('the leveller', () => {
  it('keeps how hard it was played: a louder note swings wider, levelled or not', () => {
    const at = (amp: number, level: boolean) => swing(new Run({ fx: C, fy: G, q: qOf(52), level, sampleRate: SR }).for(sine(C, amp), 0.8))[0];
    for (const level of [false, true]) {
      expect(at(0.2, level)).toBeGreaterThan(at(0.08, level));
      expect(at(0.4, level)).toBeGreaterThan(at(0.2, level));
    }
    // and levelling narrows the spread between them
    expect(at(0.4, true) / at(0.08, true)).toBeLessThan(at(0.4, false) / at(0.08, false));
  });
});

describe('the just ratio', () => {
  it('names simple ratios before merely close ones', () => {
    expect(justRatio(1.5)).toMatchObject({ p: 3, q: 2 });
    expect(justRatio(2 ** (7 / 12))).toMatchObject({ p: 3, q: 2 });
    expect(justRatio(2 ** (7 / 12)).cents).toBeCloseTo(1.955, 3);
    expect(justRatio(2 ** (4 / 12))).toMatchObject({ p: 5, q: 4 });
    expect(justRatio(2)).toMatchObject({ p: 2, q: 1, cents: 0 });
  });

  it('a tempered fifth drifts, a just one stands still', () => {
    expect(drift(C, forkAbove(C, [3, 2]))).toBeLessThan(0.05);
    expect(drift(C, C * 2 ** (7 / 12))).toBeCloseTo(Math.abs(2 * C * 2 ** (7 / 12) - 3 * C), 9);
    expect(drift(C, G)).toBeGreaterThan(0.5);
  });

  it('E against C is the third', () => {
    expect(justRatio(E / C)).toMatchObject({ p: 5, q: 4 });
  });
});
