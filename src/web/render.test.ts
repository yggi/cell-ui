import { describe, expect, it } from 'vitest';
import { PRESETS, levelMeterSpec, scopeSpec, waveformSpec } from '../dsp/plot';
import { noise } from '../dsp/signals';
import { Renderer, type Ctx, type DrawArgs } from './render';
import { functionTap } from './tap';
import { LOOKS } from './tokens';

/** A 2D context that records what is drawn: each call, with the alpha and stroke style it was made at. */
function recorder() {
  const calls: { op: string; args: number[]; alpha: number; style: unknown }[] = [];
  const state = {
    strokeStyle: '' as unknown,
    fillStyle: '' as unknown,
    lineWidth: 1,
    globalAlpha: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key as keyof typeof target];
      return (...args: unknown[]) =>
        calls.push({
          op: key,
          args: args as number[],
          alpha: target.globalAlpha,
          style: key === 'fill' || key === 'fillRect' || key === 'fillText' ? target.fillStyle : target.strokeStyle,
        });
    },
  }) as unknown as Ctx;
  return { ctx, calls };
}

const args = (over: Partial<DrawArgs>): DrawArgs => ({ width: 400, height: 200, dpr: 1, dt: 16.7, sources: {}, tokens: LOOKS.amber!.tokens, rung: 0, ...over });

/** The first point of each polyline drawn with full alpha in the beam's core. */
const firstPoints = (calls: ReturnType<typeof recorder>['calls']) => calls.filter((c) => c.op === 'moveTo').map((c) => c.args);

describe('the renderer', () => {
  it('draws a triggered scope that holds still from frame to frame', () => {
    let now = 1;
    const tap = functionTap(
      48000,
      1,
      (t) => 0.8 * Math.sin(2 * Math.PI * 440 * t),
      () => now,
    );
    const r = new Renderer(scopeSpec({ ms: 10, tau: 0 }));
    const starts: number[][] = [];
    for (const t of [1, 1.0173, 1.2391]) {
      now = t;
      const { ctx, calls } = recorder();
      r.draw(ctx, args({ sources: { tap } }));
      starts.push(firstPoints(calls).at(-1)!);
    }
    for (const s of starts) expect(Math.abs(s[1]! - starts[0]![1]!)).toBeLessThan(0.5); // within half a pixel
  });

  it('fades its afterglow by time: one stall of 200 ms leaves exp(−200/τ), and none after 10 τ', () => {
    const tap = functionTap(
      48000,
      1,
      (t) => Math.sin(2 * Math.PI * 300 * t),
      () => 1,
    );
    const r = new Renderer(scopeSpec({ tau: 120 }));
    r.draw(recorder().ctx, args({ sources: { tap } }));
    const stalled = recorder();
    r.draw(stalled.ctx, args({ sources: { tap }, dt: 200 }));
    const alphas = stalled.calls.filter((c) => c.op === 'stroke').map((c) => c.alpha);
    expect(alphas.some((a) => Math.abs(a - 0.8 * Math.exp(-200 / 120)) < 1e-9)).toBe(true);
    const late = recorder();
    r.draw(late.ctx, args({ sources: { tap }, dt: 1200 }));
    expect(late.calls.filter((c) => c.op === 'stroke').every((c) => c.alpha >= 0.09 - 1e-9 || c.alpha === 0)).toBe(true);
    expect(late.calls.filter((c) => c.op === 'stroke' && c.alpha < 0.09 && c.alpha > 0)).toHaveLength(0);
  });

  it('draws the beam in three passes where the look glows, and one from the third rung down', () => {
    const tap = functionTap(
      48000,
      1,
      (t) => Math.sin(2 * Math.PI * 300 * t),
      () => 1,
    );
    const amber = new Renderer(scopeSpec({ tau: 0, look: 'amber' }));
    const a = recorder();
    amber.draw(a.ctx, args({ sources: { tap } }));
    expect(a.calls.filter((c) => c.op === 'stroke')).toHaveLength(3);
    const b = recorder();
    amber.draw(b.ctx, args({ sources: { tap }, rung: 3 }));
    expect(b.calls.filter((c) => c.op === 'stroke')).toHaveLength(1);
    const flat = recorder();
    new Renderer(scopeSpec({ tau: 0, look: 'flat' })).draw(flat.ctx, args({ sources: { tap }, tokens: LOOKS.flat!.tokens }));
    expect(flat.calls.filter((c) => c.op === 'stroke')).toHaveLength(1);
  });

  it('refuses what it does not draw yet, with a message, and draws the rest', () => {
    const r = new Renderer(PRESETS.Spectrum!);
    expect(r.refusals.map((x) => x.why)).toEqual(['spectrum is not drawn yet', 'pitch is not drawn yet']);
    expect(new Renderer(PRESETS.Scope!).refusals).toEqual([]);
    expect(new Renderer(PRESETS.LevelMeter!).refusals).toEqual([]);
    expect(new Renderer(PRESETS.Waveform!).refusals).toEqual([]);
  });

  it('meters the level after the gain, and draws the trigger where it is set', () => {
    const tap = functionTap(
      48000,
      1,
      (t) => 0.25 * Math.sign(Math.sin(2 * Math.PI * 100 * t)),
      () => 1,
    ); // a square at −12 dBFS
    const r = new Renderer(levelMeterSpec({ floor: -60 }));
    let rec = recorder();
    for (let i = 0; i < 30; i++) r.draw((rec = recorder()).ctx, args({ sources: { tap, gain: 6, trigger: -20 }, dt: 50 }));
    const bar = rec.calls.find((c) => c.op === 'fillRect')!;
    const topDb = -60 * (bar.args[1]! / 200); // the bar's top, back in dB
    expect(Math.abs(topDb - -6)).toBeLessThan(0.2);
    const trig = rec.calls.filter((c) => c.op === 'moveTo').at(-1)!;
    expect(-60 * (trig.args[1]! / 200)).toBeCloseTo(-20, 6);
  });

  it('opens a 300 s take in under 100 ms and draws a playhead inside the view', () => {
    const take = { channels: [Float32Array.from(noise(300 * 48000, 2, 0.2))], sampleRate: 48000 };
    const r = new Renderer(waveformSpec({ view: [0, 300] }));
    const t0 = performance.now();
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ width: 1600, sources: { take, playhead: 150 } })); // the spec keeps its playhead layer by default
    expect(performance.now() - t0).toBeLessThan(100);
    expect(calls.filter((c) => c.op === 'fill')).toHaveLength(1);
    expect(calls.filter((c) => c.op === 'moveTo').at(-1)!.args[0]).toBeCloseTo(800, 6);
  });

  it('marks a held view', () => {
    const { ctx, calls } = recorder();
    new Renderer(scopeSpec()).draw(ctx, args({ rung: 4 }));
    expect(calls.find((c) => c.op === 'fillText')?.args[0]).toBe('held');
  });
});
