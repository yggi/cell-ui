import { describe, expect, it } from 'vitest';
import { LABEL_SPACING, UNITS, convert, fraction, labelWidth, place, project, ticksOf, unproject, unwrapped, valueAt, type Box, type Dim, type Unit } from './axis';

const context = { sampleRate: 48000, bpm: 120, a4: 440, loudest: 0.5 };
const SAMPLE: Record<Dim, number[]> = { time: [0.25, 3], frequency: [55, 440, 1000], level: [0.5, 0.01], interval: [100, 702], index: [2] };

describe('units', () => {
  it('convert both ways between every pair of units in a dimension', () => {
    for (const dim of Object.keys(UNITS) as Dim[]) {
      if (dim === 'index') continue;
      const units = UNITS[dim] as readonly Unit[];
      const base = units[0]!;
      for (const v of SAMPLE[dim]) {
        const start = dim === 'frequency' ? convert(dim, 'Hz', base, v, context) : v;
        for (const a of units)
          for (const b of units) {
            const there = convert(dim, a, b, convert(dim, base, a, start, context), context);
            expect(convert(dim, b, base, there, context)).toBeCloseTo(start, 9);
          }
      }
    }
  });

  it('agree on the facts', () => {
    expect(convert('frequency', 'Hz', 'midi', 440)).toBe(69);
    expect(convert('frequency', 'midi', 'oct', 60)).toBe(4);
    expect(convert('time', 'samples', 'ms', 480, context)).toBe(10);
    expect(convert('time', 'beats', 's', 4, context)).toBe(2);
    expect(convert('level', 'dBFS', 'FS', -6)).toBeCloseTo(0.501, 3);
    expect(convert('level', 'dB', 'dBFS', 0, context)).toBeCloseTo(-6.02, 2); // relative to a loudest of 0.5
    expect(convert('interval', 'ratio', 'cents', 3 / 2)).toBeCloseTo(701.955, 3);
  });

  it('refuse what they cannot convert', () => {
    expect(() => convert('index', 'channel', 'bin', 1)).toThrow();
    expect(() => convert('time', 'samples', 's', 1)).toThrow(/sample rate/);
    expect(() => convert('time', 'Hz' as Unit, 's', 1)).toThrow();
  });
});

describe('axes', () => {
  it('lay a log axis in Hz out as a linear one in midi', () => {
    const hz = place({ dim: 'frequency', unit: 'Hz', log: true }, [27.5, 14080]);
    const midi = place({ dim: 'frequency', unit: 'midi' }, [21, 129]);
    for (const f of [27.5, 110, 440, 1000, 14080]) expect(fraction(hz, f)).toBeCloseTo(fraction(midi, f, 'Hz'), 12);
    expect(fraction(hz, 880) - fraction(hz, 440)).toBeCloseTo(fraction(hz, 110) - fraction(hz, 55), 12);
    expect(valueAt(hz, fraction(hz, 1000))).toBeCloseTo(1000, 9);
  });

  it('wrap a tonal axis by pitch class and a circle of fifths by step 7', () => {
    const tonal = place({ dim: 'frequency', unit: 'midi', wrap: { period: 12 } }, [0, 12]);
    expect(fraction(tonal, 60)).toBe(0);
    expect(fraction(tonal, 67)).toBeCloseTo(7 / 12, 12);
    expect(fraction(tonal, 440, 'Hz')).toBeCloseTo(9 / 12, 12);
    const fifths = place({ dim: 'frequency', unit: 'midi', wrap: { period: 12, step: 7 } }, [0, 12]);
    // C, G, D, A, E, B, F♯ … go round one place each.
    [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5].forEach((pc, i) => expect(fraction(fifths, pc)).toBeCloseTo(i / 12, 12));
  });
});

describe('projections', () => {
  const box: Box = { x: 10, y: 20, w: 400, h: 300 };
  const points = [
    [0, 0],
    [0.25, 0.5],
    [0.6, 0.9],
    [0.99, 0.1],
  ];

  it('have inverses: cartesian and polar', () => {
    for (const proj of ['cartesian', 'polar'] as const)
      for (const [fx, fy] of points) {
        const [x, y] = project(proj, box, fx!, fy!);
        const [gx, gy] = unproject(proj, box, x, y);
        expect(gx).toBeCloseTo(fx!, 9);
        expect(gy).toBeCloseTo(fy!, 9);
      }
  });

  it("turn a spiral once an octave, so a note's octaves lie on one ray, and invert it", () => {
    const axis = place({ dim: 'frequency', unit: 'midi', wrap: { period: 12 } }, [24, 96]);
    const turns = 6;
    const rays = [36, 48, 60, 72].map((m) => {
      const [x, y] = project('spiral', box, fraction(axis, m), 0.5, unwrapped(axis, m), turns);
      return Math.atan2(y - (box.y + box.h / 2), x - (box.x + box.w / 2));
    });
    for (const r of rays) expect(r).toBeCloseTo(rays[0]!, 9);
    for (const m of [30, 47.5, 61, 90]) {
      const [x, y] = project('spiral', box, fraction(axis, m), 0.3, unwrapped(axis, m), turns);
      const [fx, fy, ux] = unproject('spiral', box, x, y, turns);
      expect(fx).toBeCloseTo(fraction(axis, m), 9);
      expect(fy).toBeCloseTo(0.3, 9);
      expect(ux).toBeCloseTo(unwrapped(axis, m), 9);
    }
  });
});

describe('labels', () => {
  // What a plot shows: every labelled tick, each clear of the last by the spacing and none past the end (#31).
  const shown = (ticks: ReturnType<typeof ticksOf>, px: number, along: 'x' | 'y') => {
    const at = ticks.filter((t) => t.label).map((t) => ({ px: t.at * px, label: t.label }));
    for (let i = 1; i < at.length; i++) expect(at[i]!.px - at[i - 1]!.px).toBeGreaterThanOrEqual(LABEL_SPACING[along]);
    for (const l of at) expect(l.px + (along === 'x' ? labelWidth(l.label) : 13)).toBeLessThanOrEqual(px);
    return at;
  };

  it("label a 1.79 s take one tick a 64 px at most, at a phone's 324 px and at 1440 px", () => {
    const time = place({ dim: 'time', unit: 's' }, [0, 1.79]);
    expect(shown(ticksOf(time, { px: 324, along: 'x' }), 324, 'x').length).toBeLessThanOrEqual(5);
    expect(shown(ticksOf(time, { px: 1440, along: 'x' }), 1440, 'x').length).toBeLessThanOrEqual(22);
    // the grid keeps its lines where a label is dropped
    expect(ticksOf(time, { px: 324, along: 'x' }).length).toBe(ticksOf(time).length);
  });

  it("label a spectrum's octaves apart at 324 px, and its frequencies up a short plot", () => {
    const hz = place({ dim: 'frequency', unit: 'Hz', log: true }, [20, 20000]);
    expect(shown(ticksOf(hz, { px: 324, along: 'x' }), 324, 'x').length).toBeGreaterThanOrEqual(3);
    expect(shown(ticksOf(hz, { px: 120, along: 'y' }), 120, 'y').length).toBeGreaterThanOrEqual(3);
  });

  it('keep every label where there is room', () => {
    const time = place({ dim: 'time', unit: 's' }, [0, 1.79]);
    expect(ticksOf(time, { px: 4000, along: 'x' }).filter((t) => t.label).length).toBe(ticksOf(time).length);
  });
});
