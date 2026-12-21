// Decision 002's axes and projections: a value in a unit, converted exactly within its dimension, laid out on an
// axis (linear, log, wrapped) as a fraction, and that fraction projected to the screen by one of three
// projections, each with its inverse, so a pointer maps back to axis units in any of them.

export type Dim = 'time' | 'frequency' | 'level' | 'interval' | 'index';

export const UNITS = {
  time: ['s', 'ms', 'samples', 'beats'],
  frequency: ['Hz', 'midi', 'oct'],
  level: ['FS', 'dBFS', 'dB'],
  interval: ['cents', 'semitones', 'ratio'],
  index: ['channel', 'bin', 'voice'],
} as const satisfies Record<Dim, readonly string[]>;

export type Unit = (typeof UNITS)[Dim][number];

export interface Axis {
  dim: Dim;
  unit: Unit;
  /** Laid out by the logarithm: Hz as midi, FS as dBFS. */
  log?: boolean;
  /** A circular axis: a value's place is its remainder over `period`, times `step` (7: a circle of fifths). */
  wrap?: { period: number; step?: number };
  /** The values at the axis's two ends, in its unit; `auto` and `follow` are the renderer's to fill. */
  range?: [number, number] | 'auto' | 'follow';
  /** `none`: a side whose places are drawn by the view (a roll's rows placed as keys). */
  ticks?: 'auto' | 'octaves' | 'notes' | 'decades' | 'bars' | 'none';
}

/** What a conversion may need: the source's rate, a tempo, the A4 reference, the loudest level seen. */
export interface UnitContext {
  sampleRate?: number;
  bpm?: number;
  a4?: number;
  /** The amplitude `dB` is relative to (the loudest seen): 1 by default, where dB and dBFS agree. */
  loudest?: number;
}

function need(value: number | undefined, what: string): number {
  if (value === undefined || !(value > 0)) throw new Error(`converting needs ${what}`);
  return value;
}

/** The unit a dimension is converted through. */
const BASE: Record<Dim, Unit> = { time: 's', frequency: 'midi', level: 'FS', interval: 'cents', index: 'channel' };

function toBase(unit: Unit, v: number, c: UnitContext): number {
  switch (unit) {
    case 'ms':
      return v / 1000;
    case 'samples':
      return v / need(c.sampleRate, 'a sample rate');
    case 'beats':
      return (v * 60) / need(c.bpm, 'a tempo');
    case 'Hz':
      return 69 + 12 * Math.log2(v / (c.a4 ?? 440));
    case 'oct':
      return 12 * v + 12; // octaves above C0, so C4 is 4
    case 'dBFS':
      return 10 ** (v / 20);
    case 'dB':
      return (c.loudest ?? 1) * 10 ** (v / 20);
    case 'semitones':
      return v * 100;
    case 'ratio':
      return 1200 * Math.log2(v);
    default:
      return v;
  }
}

function fromBase(unit: Unit, v: number, c: UnitContext): number {
  switch (unit) {
    case 'ms':
      return v * 1000;
    case 'samples':
      return v * need(c.sampleRate, 'a sample rate');
    case 'beats':
      return (v * need(c.bpm, 'a tempo')) / 60;
    case 'Hz':
      return (c.a4 ?? 440) * 2 ** ((v - 69) / 12);
    case 'oct':
      return (v - 12) / 12;
    case 'dBFS':
      return v > 0 ? 20 * Math.log10(v) : -Infinity;
    case 'dB':
      return v > 0 ? 20 * Math.log10(v / (c.loudest ?? 1)) : -Infinity;
    case 'semitones':
      return v / 100;
    case 'ratio':
      return 2 ** (v / 1200);
    default:
      return v;
  }
}

/** `v` in `from` as a value in `to`, both units of `dim`; index units do not convert into each other. */
export function convert(dim: Dim, from: Unit, to: Unit, v: number, c: UnitContext = {}): number {
  if (from === to) return v; // the drawing's fast path: a reading already in its axis's unit
  for (const u of [from, to]) if (!(UNITS[dim] as readonly string[]).includes(u)) throw new Error(`${u} is not a unit of ${dim}`);
  if (dim === 'index') throw new Error(`${from} and ${to} are different indices`);
  return fromBase(to, toBase(from, v, c), c);
}

/** The unit an axis is laid out linearly in: a log axis in Hz is a linear one in midi, in FS one in dBFS. */
function layoutUnit(axis: Axis): Unit {
  if (!axis.log) return axis.unit;
  if (axis.dim === 'frequency' && axis.unit === 'Hz') return 'midi';
  if (axis.dim === 'level' && axis.unit === 'FS') return 'dBFS';
  if (axis.dim === 'interval' && axis.unit === 'ratio') return 'cents';
  throw new Error(`a ${axis.unit} axis has no log layout`);
}

/** A resolved axis: its range fixed, ready to place values. */
export interface Placed {
  axis: Axis;
  /** The two ends in the layout unit. */
  lo: number;
  hi: number;
  context: UnitContext;
}

export function place(axis: Axis, range: [number, number], context: UnitContext = {}): Placed {
  const u = layoutUnit(axis);
  return { axis, lo: convert(axis.dim, axis.unit, u, range[0], context), hi: convert(axis.dim, axis.unit, u, range[1], context), context };
}

/** Where `v` (in `unit`, the axis's own by default) lies along a placed axis: 0 at its start, 1 at its end. */
export function fraction(p: Placed, v: number, unit: Unit = p.axis.unit): number {
  const u = convert(p.axis.dim, unit, layoutUnit(p.axis), v, p.context);
  const wrap = p.axis.wrap;
  if (wrap) {
    const step = wrap.step ?? 1;
    const r = ((((u - p.lo) * step) % wrap.period) + wrap.period) % wrap.period;
    return r / wrap.period;
  }
  return (u - p.lo) / (p.hi - p.lo);
}

/** The fraction along the axis's whole range, unwrapped: how far round the spiral a value is. */
export function unwrapped(p: Placed, v: number, unit: Unit = p.axis.unit): number {
  const u = convert(p.axis.dim, unit, layoutUnit(p.axis), v, p.context);
  return (u - p.lo) / (p.hi - p.lo);
}

/** The value (in the axis's unit) at a fraction, the inverse of `fraction` for an unwrapped axis. */
export function valueAt(p: Placed, f: number): number {
  return convert(p.axis.dim, layoutUnit(p.axis), p.axis.unit, p.lo + f * (p.hi - p.lo), p.context);
}

export type Projection = 'cartesian' | 'polar' | 'spiral';

/** Where a frame draws: its box on the canvas, in pixels. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The hole in the middle of a polar or spiral frame, a fraction of its radius. */
export const INNER = 0.12;

/**
 * A point at fractions (fx, fy) of the frame's axes to the screen. For the spiral, `turns` is how many times x's
 * wrap goes round in its range and `ux` how far along the range x is, unwrapped: the radius grows a ring a turn,
 * and y places the point within its ring.
 */
export function project(proj: Projection, box: Box, fx: number, fy: number, ux = fx, turns = 1): [number, number] {
  if (proj === 'cartesian') return [box.x + fx * box.w, box.y + (1 - fy) * box.h];
  const R = Math.min(box.w, box.h) / 2;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const angle = 2 * Math.PI * fx - Math.PI / 2; // 0 at the top, clockwise
  const rf = proj === 'polar' ? fy : (ux * turns + fy) / (turns + 1);
  const r = R * (INNER + (1 - INNER) * rf);
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

/** A screen point back to (fx, fy, ux): the inverse of `project`; the spiral's y is read within the ring the point is in. */
export function unproject(proj: Projection, box: Box, x: number, y: number, turns = 1): [number, number, number] {
  if (proj === 'cartesian') {
    const fx = (x - box.x) / box.w;
    return [fx, 1 - (y - box.y) / box.h, fx];
  }
  const R = Math.min(box.w, box.h) / 2;
  const dx = x - (box.x + box.w / 2);
  const dy = y - (box.y + box.h / 2);
  const fx = ((((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI)) % 1) + 1) % 1;
  const rf = (Math.hypot(dx, dy) / R - INNER) / (1 - INNER);
  if (proj === 'polar') return [fx, rf, fx];
  const s = rf * (turns + 1) - fx; // = ring + fy
  const ring = Math.floor(s + 1e-9);
  return [fx, s - ring, (ring + fx) / turns];
}

/** A tick: where it lies (a fraction of the axis) and what it says. */
export interface Tick {
  at: number;
  label: string;
  /** A major line (an octave, a whole division, 0 dB), drawn stronger. */
  major: boolean;
}

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

const trim = (v: number) => String(Math.round(v * 1000) / 1000);

/** The least distance between two labels, CSS px: across, a label like `1000 ms` and a gap; up, a line of 10 px type and a gap (#31). */
export const LABEL_SPACING = { x: 64, y: 18 } as const;

/** About how wide a label is at the graticule's 10 px type, CSS px, with its 3 px inset: 6 a character. */
export const labelWidth = (label: string) => 3 + 6 * label.length;

/**
 * The ticks a placed axis shows: octaves on frequency, divisions on time, steps of dB or FS on level. Given how long
 * the axis is on screen (`fit`), a tick keeps its line but loses its label where it would lie closer to the last
 * label than `LABEL_SPACING` or run past the axis' end: the grid may be denser than its labels.
 */
export function ticksOf(p: Placed, fit?: { px: number; along: 'x' | 'y' }): Tick[] {
  const ticks = ticksIn(p);
  if (!fit) return ticks;
  const spacing = LABEL_SPACING[fit.along];
  let last = -Infinity;
  return ticks
    .sort((a, b) => a.at - b.at)
    .map((t) => {
      const px = t.at * fit.px;
      const extent = fit.along === 'x' ? labelWidth(t.label) : 13;
      if (px - last < spacing || px + extent > fit.px) return { ...t, label: '' };
      last = px;
      return t;
    });
}

function ticksIn(p: Placed): Tick[] {
  const { axis } = p;
  const out: Tick[] = [];
  if (axis.ticks === 'none') return out;
  const [a, b] = [valueAt(p, 0), valueAt(p, 1)];
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (axis.dim === 'frequency' && axis.unit === 'Hz') {
    for (let c = 16.351597831287414; c <= hi * 1.000001; c *= 2)
      if (c >= lo * 0.999999) out.push({ at: fraction(p, c), label: c >= 1000 ? `${trim(c / 1000)}k` : `${Math.round(c)}`, major: true });
  } else if (axis.dim === 'frequency' && axis.unit === 'midi') {
    // A note axis: every note named where an octave or two is shown, every C otherwise.
    const each = hi - lo <= 24 ? 1 : 12;
    for (let v = Math.ceil(lo / each - 1e-9) * each; v <= hi + 1e-9; v += each)
      out.push({ at: fraction(p, v), label: each === 1 ? NOTE_NAMES[((v % 12) + 12) % 12]! : `C${v / 12 - 1}`, major: v % 12 === 0 });
  } else if (axis.dim === 'time') {
    const step = niceStep((hi - lo) / 10);
    for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) {
      const v = k * step;
      out.push({
        at: fraction(p, v),
        label: axis.unit === 's' && step < 1 ? `${trim(v * 1000)} ms` : `${trim(v)} ${axis.unit}`,
        major: Math.abs(v - Math.round(v / (step * 5)) * step * 5) < step / 1000,
      });
    }
  } else if (axis.dim === 'interval' && axis.unit === 'cents') {
    // A tuner's axis: a tick each 10 cents, sharp signed.
    for (let v = Math.ceil(lo / 10) * 10; v <= hi + 1e-9; v += 10) out.push({ at: fraction(p, v), label: v > 0 ? `+${v}` : `${v}`, major: v === 0 });
  } else if (axis.dim === 'level' && axis.unit !== 'FS') {
    const step = hi - lo > 40 ? 12 : 6;
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push({ at: fraction(p, v), label: `${v}`, major: v === 0 });
  } else if (axis.dim === 'level') {
    for (const v of [-1, -0.5, 0, 0.5, 1]) if (v >= lo && v <= hi) out.push({ at: fraction(p, v), label: trim(v), major: v === 0 });
  }
  return out;
}

/** 1, 2 or 5 times a power of ten, the nearest at or above `raw`. */
export function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw * 0.999999) return m * p;
  return 10 * p;
}
