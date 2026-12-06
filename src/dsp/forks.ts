// Lifted from yggi/quintenzirkel src/4-ink/harmonograph.js @ 5166260: the harmonograph's two forks, its ember,
// its leveller and its just ratio, as a pure reading with its state in an object (decision 002). Adapted: the page's
// globals are options, the screen's pixels are the frame's units, and a gap past CATCH_UP resets the forks.
//
// Two tuning forks, each a driven, damped oscillator, `x'' + (ω/Q)·x' + ω²·x = ω²·s(t)/Q`, integrated by semi-implicit
// Euler at the audio rate over exactly the samples that elapsed. `s(t)` is the signal plus a floor of seeded noise,
// so in silence the spot wanders at the forks' own bandwidth, f/Q: the ember reports how sharp they are.

/** How far behind the forks may catch up, ms; past it they start again (decision 004). */
export const FORKS_CATCH_UP = 100;

/** The swing the figure is framed to, and where the leveller goes home when the signal goes quiet. */
const REF = 0.35;
/** The leveller's soft knee: 0 frames every signal alike, 1 leaves it as it came. */
const KNEE = 0.6;
/** The push below which there is nothing to level: the ember alone. */
export const QUIET = 2e-3;
/** The ember's floor, before its scaling by Q. */
const FLOOR = 0.1;
/** Where the reference swing lies, as a fraction of the frame's half: Quintenzirkel's 0.43 of the screen. */
export const FRAME = 0.86;
/** At most this many points a frame, whatever the samples: a figure, not a sample dump. */
const POINTS = 420;

export interface ForkOptions {
  /** The fork across, Hz. */
  fx: number;
  /** The fork up, Hz. */
  fy: number;
  /** How sharply they are tuned: 15 (dull, follows anything) to 825 (rings for seconds). */
  q: number;
  /** The figure's size, a multiplier: 1 frames the reference swing at `FRAME`. */
  gain?: number;
  /** Level the figure: frame loud and quiet signals alike, with a soft knee. Off by default. */
  level?: boolean;
  /** The ember: a floor of noise the forks always hear. On by default. */
  ember?: boolean;
  sampleRate: number;
}

interface Fork {
  x: number;
  v: number;
}

/** A Q from a 0–100 resonance setting, as Quintenzirkel's slider: 15 at 0, 825 at 100. */
export const qOf = (resonance: number) => 15 * 55 ** (resonance / 100);

/** The forks' state: their swings, how hard the signal pushes, the figure's scale, the ember's seed. */
export class Forks {
  x: Fork = { x: 0, v: 0 };
  y: Fork = { x: 0, v: 0 };
  /** How hard the signal pushes, decaying. */
  drive = 0;
  /** The forks' widest swing, decaying. */
  peak = 1e-4;
  /** The swing framed at `FRAME`, eased toward what the leveller wants. */
  ref = REF;
  /** Seeded, not Math.random: an ember that traces the same path on every load is one a test can measure. */
  private seed = 0x2f6e2b1;
  /** Whether the forks started again on the last run (a gap past the catch-up): the figure's head starts over. */
  restarted = false;

  /** xorshift, −1…1. */
  private noise(): number {
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s;
    return (s | 0) / 2147483648;
  }

  /** Whether only the ember drives them. */
  get quiet(): boolean {
    return this.drive < QUIET;
  }

  /** The figure's scale: a fork's swing times this is its place in the frame's units (−1…1 across the frame). */
  scale(o: ForkOptions): number {
    return (FRAME * (o.gain ?? 1)) / this.ref;
  }

  /** The spot: where the forks are now, in the frame's units. */
  spot(o: ForkOptions): [number, number] {
    const k = this.scale(o);
    return [clampUnit(this.x.x * k), clampUnit(this.y.x * k)];
  }

  /**
   * Run the forks over the newest `n` samples of `signal` (or silence where it is shorter), `dt` ms after the last
   * run, and write the figure's points, decimated, into `out` as x, y pairs in the frame's units; returns how many
   * points. `n` is the samples `dt` covers, at most FORKS_CATCH_UP's worth; past that, the forks start again.
   */
  run(signal: Float32Array | undefined, dt: number, o: ForkOptions, out: Float32Array): number {
    this.restarted = false;
    if (dt > FORKS_CATCH_UP) {
      this.x = { x: 0, v: 0 };
      this.y = { x: 0, v: 0 };
      this.drive = 0;
      this.peak = 1e-4;
      this.ref = REF;
      this.restarted = true;
      dt = 1000 / 60;
    }
    const sr = o.sampleRate;
    const h = 1 / sr;
    const n = Math.max(1, Math.min(Math.round((sr * dt) / 1000), Math.round((sr * FORKS_CATCH_UP) / 1000)));
    const from = signal ? signal.length - n : 0;
    const wx = 2 * Math.PI * o.fx;
    const wy = 2 * Math.PI * o.fy;
    const Q = o.q;
    // The floor is scaled by Q^0.62 to undo the 1/Q in the drive: the spark's size holds, its rate carries the bandwidth.
    const floor = o.ember === false ? 0 : FLOOR * (Q / 110) ** 0.62;
    const dec = Math.max(1, Math.floor(n / POINTS));
    const fx = this.x;
    const fy = this.y;
    const k = this.scale(o);
    let push = 0;
    let p = 0;
    for (let i = 0; i < n; i++) {
      const smp = signal && from + i >= 0 ? signal[from + i]! : 0;
      const s = smp + (floor ? floor * this.noise() : 0);
      if (smp > push) push = smp;
      else if (-smp > push) push = -smp;
      fx.v += (wx * wx * (s / Q - fx.x) - (wx / Q) * fx.v) * h;
      fx.x += fx.v * h;
      fy.v += (wy * wy * (s / Q - fy.x) - (wy / Q) * fy.v) * h;
      fy.x += fy.v * h;
      if (i % dec === 0 && p + 1 < out.length) {
        out[p++] = clampUnit(fx.x * k);
        out[p++] = clampUnit(fy.x * k);
      }
    }
    // What the signal is doing, decaying: a fork at Q 825 rings for a second after the last note, and the floor never stops.
    const s = dt / 1000;
    this.drive = Math.max(push, this.drive * 0.5 ** (s / 0.4));
    this.peak = Math.max(Math.abs(fx.x), Math.abs(fy.x), this.peak * 0.5 ** (s / 1.5));
    // Levelling with a soft knee frames the figure without flattening how hard it was played; in silence there is
    // nothing to level, so the reference goes home, easing rather than stepping.
    const want = o.level && !this.quiet ? REF ** (1 - KNEE) * Math.max(this.peak, QUIET) ** KNEE : REF;
    this.ref += (want - this.ref) * (1 - Math.exp(-s / 0.5));
    return p / 2;
  }
}

/** Twice the frame either way, as Quintenzirkel's clamp: a wild swing leaves the frame, but not to infinity. */
const clampUnit = (v: number) => Math.max(-2 * FRAME, Math.min(2 * FRAME, v));

export interface JustRatio {
  p: number;
  q: number;
  /** How far the ratio lies from p:q, cents, unsigned. */
  cents: number;
}

/** The simple ratio nearest `r`, q up to 12, simple ones preferred over merely close: scored by cents + 6·log2(p·q). */
export function justRatio(r: number): JustRatio {
  let best = { p: 1, q: 1, cents: Math.abs(1200 * Math.log2(r)) };
  let score = Infinity;
  for (let q = 1; q <= 12; q++) {
    const p = Math.round(r * q);
    if (p < 1) continue;
    const cents = Math.abs(1200 * Math.log2(r / (p / q)));
    const s = cents + 6 * Math.log2(p * q);
    if (s < score) ((score = s), (best = { p, q, cents }));
  }
  return best;
}

/** How fast the figure turns, Hz: how far `fy` lies from p/q of `fx`; under 0.05 the figure stands still. */
export function drift(fx: number, fy: number, j: JustRatio = justRatio(fy / fx)): number {
  return Math.abs(j.q * fy - j.p * fx);
}

/** The fork up for a ratio of the fork across, pulled `cents` off it. */
export function forkAbove(fx: number, [p, q]: readonly [number, number], cents = 0): number {
  return ((fx * p) / q) * 2 ** (cents / 1200);
}
