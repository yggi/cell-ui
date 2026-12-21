import { describe, expect, it } from 'vitest';
import { fraction } from '../dsp/axis';
import { PRESETS, harmonographSpec, rollSpec, tunerSpec, levelMeterSpec, lissajousSpec, scopeSpec, spectrographSpec, spectrumSpec, waterfallSpec, waveformSpec } from '../dsp/plot';
import { spectrogramOf } from '../dsp/spectrogram';
import { peakPyramid } from '../dsp/peaks';
import { indexNotes } from '../dsp/notes';
import { groupHex, pitchHex } from '../dsp/pitch-colour';
import { noise } from '../dsp/signals';
import { Renderer, pyramidOf, rgbOfCss, toneTable, type Ctx, type DrawArgs, type Take } from './render';
import { Supplier, type TraceReading } from './supply';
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
    expect(new Renderer({ ...PRESETS.Spectrum!, layers: [{ source: 'tap', reading: 'chroma', mark: 'bars' }] }).refusals.map((x) => x.why)).toEqual(['chroma is not drawn yet']);
    expect(new Renderer(PRESETS.Tuner!).refusals).toEqual([]);
    expect(new Renderer(PRESETS.Wheel!).refusals.map((x) => x.why)).toEqual(['an image is drawn on a cartesian frame only, for now (#8)']);
    for (const name of ['Spectrum', 'Spectrum wheel', 'Tonal spectrum', 'Waterfall', 'Spectrograph', 'Scalogram'])
      expect([name, new Renderer(PRESETS[name]!).refusals]).toEqual([name, []]);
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
    // the bar in zones: the beam's colour to the trigger, the warning's from it to its top
    const [low, high] = rec.calls.filter((c) => c.op === 'fillRect');
    const dbAt = (y: number) => -60 * (y / 200); // back in dB
    expect([low!.style, high!.style]).toEqual([LOOKS.amber!.tokens['--cell-ui-beam'], LOOKS.amber!.tokens['--cell-ui-warn']]);
    expect(dbAt(low!.args[1]!)).toBeCloseTo(-20, 6);
    expect(Math.abs(dbAt(high!.args[1]!) - -6)).toBeLessThan(0.2);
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

  it("draws a take from its kept peaks as from its own, in under a quarter of the time, and makes its own when they don't fit", () => {
    const samples = Float32Array.from(noise(300 * 48000, 3, 0.3));
    const made = peakPyramid(samples);
    const kept = { block: made.block, min: made.min, max: made.max };
    const drawn = (take: Take) => {
      const { ctx, calls } = recorder();
      const t0 = performance.now();
      new Renderer(waveformSpec({ view: [0, 300] })).draw(ctx, args({ width: 1600, sources: { take } }));
      return { ms: performance.now() - t0, path: calls.filter((c) => c.op === 'lineTo').map((c) => c.args) };
    };
    const own = drawn({ channels: [samples], sampleRate: 48000 });
    const fromKept = drawn({ channels: [samples], sampleRate: 48000, peaks: [kept] });
    expect(fromKept.path).toEqual(own.path);
    expect(fromKept.ms).toBeLessThan(own.ms / 4); // the columns alone, about 5 ms against 45
    // kept for another length: ignored, the pyramid made from the samples
    const short = { block: 256, min: made.min.subarray(1), max: made.max.subarray(1) };
    expect(pyramidOf(samples, short).min).toEqual(made.min);
    expect(pyramidOf(samples, kept).min).toBe(made.min);
  });

  it('draws a level from 3 dB under full scale hot', () => {
    const tap = functionTap(
      48000,
      1,
      (t) => 0.9 * Math.sign(Math.sin(2 * Math.PI * 100 * t)),
      () => 1,
    ); // a square at −0.9 dBFS
    const r = new Renderer(levelMeterSpec({ floor: -60 }));
    let rec = recorder();
    for (let i = 0; i < 30; i++) r.draw((rec = recorder()).ctx, args({ sources: { tap, trigger: -20 }, dt: 50 }));
    const bars = rec.calls.filter((c) => c.op === 'fillRect').slice(0, 3);
    const t = LOOKS.amber!.tokens;
    expect(bars.map((b) => b.style)).toEqual([t['--cell-ui-beam'], t['--cell-ui-warn'], t['--cell-ui-hot']]);
    expect(-60 * (bars[2]!.args[1]! / 200)).toBeCloseTo(-0.9, 0);
  });

  it('marks a held view', () => {
    const { ctx, calls } = recorder();
    new Renderer(scopeSpec()).draw(ctx, args({ rung: 4 }));
    expect(calls.find((c) => c.op === 'fillText')?.args[0]).toBe('held');
  });
});

describe('the frequency views', () => {
  const RATE = 48000;
  const sineTap = (hz: number, amplitude = 0.5) => functionTap(RATE, 1, (t) => amplitude * Math.sin(2 * Math.PI * hz * t));
  /** The polyline the beam drew last, as [x, y] pairs: the core pass of the curve. */
  const lastCurve = (calls: ReturnType<typeof recorder>['calls']) => {
    const starts = calls.flatMap((c, i) => (c.op === 'moveTo' ? [i] : []));
    const from = starts[starts.length - 2]!; // the last is the hold's
    const out: number[][] = [];
    for (let i = from; i < calls.length && (i === from || calls[i]!.op === 'lineTo'); i++) out.push(calls[i]!.args);
    return out;
  };

  it('draws a sine’s spectrum peaking at its frequency, at its level', () => {
    const r = new Renderer(spectrumSpec());
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ sources: { tap: sineTap(1000) } }));
    const curve = lastCurve(calls);
    const top = curve.reduce((best, p) => (p[1]! < best[1]! ? p : best));
    const g = r.geometry(400, 200, 1);
    expect(top[0]! / 400).toBeCloseTo(fraction(g.x, 1000), 2);
    expect(1 - top[1]! / 200).toBeCloseTo(fraction(g.y, -6.02), 2); // 0.5 is −6 dBFS
  });

  it('holds a peak 500 ms, then lets it fall at 1.1 of the range a second', () => {
    const r = new Renderer(spectrumSpec({ floor: -90 }));
    const { ctx } = recorder();
    let amplitude = 0.5;
    const tap = functionTap(RATE, 1, (t) => amplitude * Math.sin(2 * Math.PI * 1000 * t));
    r.draw(ctx, args({ sources: { tap } }));
    const state = (r as unknown as { states: { hold: Float64Array }[] }).states[0]!;
    const peak = Math.max(...state.hold);
    amplitude = 0;
    for (let k = 0; k < 5; k++) r.draw(ctx, args({ dt: 100, sources: { tap } }));
    expect(Math.max(...state.hold)).toBeCloseTo(peak, 6);
    r.draw(ctx, args({ dt: 100, sources: { tap } }));
    expect(Math.max(...state.hold)).toBeCloseTo(peak - 99 * 0.1, 6);
  });

  it('folds an A in any octave onto the A of one octave', () => {
    for (const hz of [110, 440, 1760]) {
      const r = new Renderer(spectrumSpec({ fold12: true, hold: false }));
      const { ctx, calls } = recorder();
      r.draw(ctx, args({ sources: { tap: sineTap(hz) } }));
      const curve = calls.filter((c) => c.op === 'moveTo' || c.op === 'lineTo').slice(-25);
      const top = curve.reduce((best, p) => (p.args[1]! < best.args[1]! ? p : best));
      expect([hz, Math.round((top.args[0]! / 400) * 12)]).toEqual([hz, 9]);
    }
  });

  it('draws a spectrum wheel round a circle, the floor its inner ring', () => {
    const r = new Renderer(spectrumSpec({ coords: 'polar', mark: 'line', hold: false }));
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ width: 300, height: 300, sources: { tap: sineTap(1000, 0) } }));
    // Silence: every point on the floor, at the inner ring's radius.
    const pts = calls.filter((c) => c.op === 'lineTo').map((c) => Math.hypot(c.args[0]! - 150, c.args[1]! - 150));
    for (const radius of pts) expect(radius).toBeCloseTo(150 * 0.12, 3);
  });

  it('estimates the pitch at most every 100 ms, holding the needle between', () => {
    const r = new Renderer(spectrumSpec({ pitch: true, hold: false }));
    let hz = 440;
    const tap = functionTap(RATE, 1, (t) => 0.5 * Math.sin(2 * Math.PI * hz * t));
    const needleX = () => {
      const { ctx, calls } = recorder();
      r.draw(ctx, args({ dt: 50, sources: { tap } }));
      const moves = calls.filter((c) => c.op === 'moveTo');
      return moves[moves.length - 1]!.args[0]!;
    };
    const g = r.geometry(400, 200, 1);
    expect(needleX() / 400).toBeCloseTo(fraction(g.x, 440), 2);
    hz = 880;
    expect(needleX() / 400).toBeCloseTo(fraction(g.x, 440), 2); // 50 ms on: still the last estimate
    expect(needleX() / 400).toBeCloseTo(fraction(g.x, 880), 2); // 100 ms on: estimated again
  });

  it('scrolls a waterfall a row each 40 ms, newest on top, and marks a gap it cannot catch up on', () => {
    const r = new Renderer(waterfallSpec({ seconds: 1 }));
    const { ctx } = recorder();
    const tap = sineTap(1000);
    r.draw(ctx, args({ dt: 40, sources: { tap } }));
    const img = r.imageOf(0)!;
    expect([img.w, img.h]).toEqual([Math.floor(24 * Math.log2(16000 / 27.5) + 1e-9) + 1, 25]);
    const row = (k: number) => img.data.subarray(k * img.w * 4, (k + 1) * img.w * 4);
    const brightest = (k: number) => {
      const px = row(k);
      let best = 0;
      for (let b = 0; b < img.w; b++) if (px[b * 4]! + px[b * 4 + 1]! + px[b * 4 + 2]! > px[best * 4]! + px[best * 4 + 1]! + px[best * 4 + 2]!) best = b;
      return best;
    };
    const band = Math.round(24 * Math.log2(1000 / 27.5));
    expect(brightest(0)).toBe(band);
    expect(brightest(1)).not.toBe(band); // not yet written
    r.draw(ctx, args({ dt: 80, sources: { tap } }));
    expect([brightest(0), brightest(1), brightest(2)]).toEqual([band, band, band]);
    r.draw(ctx, args({ dt: 2000, sources: { tap } }));
    const ink = rgbOfCss(LOOKS.amber!.tokens['--cell-ui-ink']);
    expect([...row(1).subarray(0, 3)]).toEqual(ink);
    expect(brightest(0)).toBe(band);
    expect(brightest(4)).toBe(band); // the rows before the gap, scrolled by two
  });

  it('draws a spectrogram’s ready columns only, the highest band on the top row, in the tone table’s colours', () => {
    const x = Float32Array.from({ length: RATE }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 1000 * i) / RATE));
    const whole = spectrogramOf(x, RATE);
    const grid = { ...whole, ready: 10 };
    const r = new Renderer(spectrographSpec({ view: [0, 1] }));
    const { ctx } = recorder();
    r.draw(ctx, args({ sources: { grid } }));
    const img = r.imageOf(0)!;
    expect([img.w, img.h]).toEqual([whole.columns, whole.bands]);
    const tones = toneTable(whole.bands, whole.lowHz, whole.perOctave, 'pitch', LOOKS.amber!.tokens);
    const at = (c: number, b: number) => [...img.data.subarray(((whole.bands - 1 - b) * img.w + c) * 4, ((whole.bands - 1 - b) * img.w + c) * 4 + 4)];
    const v = whole.levels[5 * whole.bands + 40]!;
    expect(at(5, 40)).toEqual([...tones.subarray(40 * 768 + v * 3, 40 * 768 + v * 3 + 3), 255]);
    expect(at(10, 40)).toEqual([0, 0, 0, 0]); // not ready: not coloured
  });

  it('colours a band from the face at silence to its pitch, and toward white at full scale', () => {
    const tones = toneTable(12, 261.6255653005986, 12, 'pitch', LOOKS.flat!.tokens);
    expect([...tones.subarray(0, 3)]).toEqual(rgbOfCss(LOOKS.flat!.tokens['--cell-ui-face']));
    const full = [...tones.subarray(255 * 3, 256 * 3)];
    expect(full[0]).toBeGreaterThan(full[1]!); // C is red
    expect(Math.min(...full)).toBeGreaterThan(150); // and pale at full scale
  });

  it('draws a figure fresh in at most 8 dwell buckets, three passes each where the look glows, and one each without', () => {
    let now = 1;
    const tap = functionTap(
      48000,
      2,
      (t, ch) => 0.5 * Math.sin(2 * Math.PI * (ch ? 392 : 261.63) * t),
      () => now,
    );
    for (const [spec, bloom, passes] of [
      [harmonographSpec({ fx: 261.63, fy: 392 }), 'stroke', 3],
      [lissajousSpec(), 'stroke', 3],
      [lissajousSpec(), 'css', 1],
    ] as const) {
      const r = new Renderer(spec);
      expect(r.refusals).toEqual([]);
      let strokes = 0;
      for (let f = 0; f < 10; f++) {
        now += 1 / 60;
        const { ctx, calls } = recorder();
        r.draw(ctx, args({ width: 400, height: 400, sources: { tap }, bloom }));
        strokes = calls.filter((c) => c.op === 'stroke').length;
        expect(strokes).toBeLessThanOrEqual(8 * passes);
        expect(strokes % passes).toBe(0);
      }
      expect(strokes).toBeGreaterThan(0);
    }
  });

  it('starts a figure over after a gap past the catch-up, joining nothing across it', () => {
    let now = 1;
    const tap = functionTap(
      48000,
      1,
      (t) => 0.5 * Math.sin(2 * Math.PI * 261.63 * t),
      () => now,
    );
    const r = new Renderer(harmonographSpec({ fx: 261.63, fy: 392 }));
    for (let f = 0; f < 5; f++) ((now += 1 / 60), r.draw(recorder().ctx, args({ width: 400, height: 400, sources: { tap } })));
    now += 0.5;
    r.draw(recorder().ctx, args({ width: 400, height: 400, sources: { tap }, dt: 500 }));
    expect(r.forksOf(0)?.restarted).toBe(true);
  });
});

describe("an app's own readings (#55)", () => {
  /** A semitone's bands, A0 up, silent but one: what Jambot's tuner hands its views. */
  const bands = (hz: number, db = -12) => {
    const out = new Float64Array(88).fill(-120);
    out[Math.round(12 * Math.log2(hz / 27.5))] = db;
    return { db: out, lowHz: 27.5, perOctave: 12 };
  };
  const brightestOf = (img: { w: number; data: Uint8ClampedArray }, k: number) => {
    const px = img.data.subarray(k * img.w * 4, (k + 1) * img.w * 4);
    let best = 0;
    for (let b = 0; b < img.w; b++) if (px[b * 4]! + px[b * 4 + 1]! + px[b * 4 + 2]! > px[best * 4]! + px[best * 4 + 1]! + px[best * 4 + 2]!) best = b;
    return best;
  };

  it('draws a fed spectrum peaking at its band, at its level, the same as a tap’s would', () => {
    const r = new Renderer(spectrumSpec());
    const supply = new Supplier<ReturnType<typeof bands>>();
    supply.push(bands(1000 * 2 ** (1 / 48)));
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ sources: { tap: supply } }));
    const starts = calls.flatMap((c, i) => (c.op === 'moveTo' ? [i] : []));
    const from = starts[starts.length - 2]!;
    const curve: number[][] = [];
    for (let i = from; i < calls.length && (i === from || calls[i]!.op === 'lineTo'); i++) curve.push(calls[i]!.args);
    const top = curve.reduce((best, p) => (p[1]! < best[1]! ? p : best));
    const g = r.geometry(400, 200, 1);
    expect(Math.abs(top[0]! / 400 - fraction(g.x, 1000))).toBeLessThan(0.01);
    expect(1 - top[1]! / 200).toBeCloseTo(fraction(g.y, -12), 2);
  });

  it("draws a supply's bins too, as an analyser node gives them", () => {
    const r = new Renderer(spectrumSpec());
    const binHz = 48000 / 16384;
    const db = new Float32Array(8192).fill(-140);
    db[Math.round(2000 / binHz)] = -20;
    const supply = new Supplier<{ db: Float32Array; binHz: number }>();
    supply.push({ db, binHz });
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ sources: { tap: supply } }));
    const ys = calls.filter((c) => c.op === 'lineTo').map((c) => c.args);
    const top = ys.reduce((best, p) => (p[1]! < best[1]! ? p : best));
    expect(Math.abs(top[0]! / 400 - fraction(r.geometry(400, 200, 1).x, 2000))).toBeLessThan(0.01);
  });

  it('scrolls a fed waterfall a row for each reading and none while the count stands, and starts over when cleared', () => {
    const r = new Renderer(waterfallSpec({ seconds: 1, lowHz: 27.5, highHz: 4186.01 }));
    const supply = new Supplier<ReturnType<typeof bands>>();
    const { ctx } = recorder();
    const draw = () => r.draw(ctx, args({ dt: 16.7, sources: { tap: supply } }));
    const a4 = Math.round(24 * Math.log2(440 / 27.5));
    const e5 = Math.round(24 * Math.log2(659.26 / 27.5));
    supply.push(bands(440));
    draw();
    const img = r.imageOf(0)!;
    expect(brightestOf(img, 0)).toBe(a4);
    // frames with nothing new: nothing scrolls, however long they take
    for (let i = 0; i < 10; i++) draw();
    expect(brightestOf(img, 1)).not.toBe(a4);
    supply.push(bands(659.26));
    draw();
    expect([brightestOf(img, 0), brightestOf(img, 1)]).toEqual([e5, a4]);
    // two readings between frames: two rows
    supply.push(bands(440));
    supply.push(bands(440));
    draw();
    expect([brightestOf(img, 0), brightestOf(img, 1), brightestOf(img, 2)]).toEqual([a4, a4, e5]);
    supply.clear();
    draw();
    expect(r.imageOf(0)).not.toBe(img);
    expect(brightestOf(r.imageOf(0)!, 0)).not.toBe(a4);
  });

  it('reads a fed spectrum once for each reading, not once a frame', () => {
    const r = new Renderer(spectrumSpec({ hold: false }));
    let reads = 0;
    const db = new Float64Array(88).fill(-60);
    const counted = new Proxy(db, {
      get(target, key) {
        if (key === '0') reads++;
        const v = Reflect.get(target, key);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
    const supply = new Supplier<{ db: Float64Array; lowHz: number; perOctave: number }>();
    supply.push({ db: counted, lowHz: 27.5, perOctave: 12 });
    for (let i = 0; i < 20; i++) r.draw(recorder().ctx, args({ sources: { tap: supply } }));
    const once = reads;
    expect(once).toBeGreaterThan(0);
    supply.push({ db: counted, lowHz: 27.5, perOctave: 12 });
    for (let i = 0; i < 20; i++) r.draw(recorder().ctx, args({ sources: { tap: supply } }));
    expect(reads).toBe(2 * once);
  });

  it('draws a trace through its points, broken at a gap, and held between points as steps', () => {
    const spec = {
      frame: { x: { dim: 'time', unit: 's', range: [-2, 0] }, y: { dim: 'level', unit: 'FS', range: [0, 1] }, projection: 'cartesian' },
      layers: [{ source: 'v', reading: 'trace', mark: 'line' }],
      look: 'flat',
    } as const;
    const supply = new Supplier<TraceReading>();
    supply.push({ t: [-2, -1.5, -1, -0.5, 0], v: [0, 0.5, NaN, 0.25, 1] });
    const lines = new Renderer(structuredClone(spec) as never);
    const plain = recorder();
    lines.draw(plain.ctx, args({ sources: { v: supply } }));
    const last = plain.calls.slice(plain.calls.map((c) => c.op).lastIndexOf('beginPath'));
    expect(last.filter((c) => c.op === 'moveTo').map((c) => c.args)).toEqual([
      [0, 200],
      [300, 150],
    ]);
    expect(last.filter((c) => c.op === 'lineTo').map((c) => c.args)).toEqual([
      [100, 100],
      [400, 0],
    ]);
    const stepped = new Renderer({ ...structuredClone(spec), layers: [{ source: 'v', reading: 'trace', mark: 'line', options: { steps: true } }] } as never);
    const held = recorder();
    stepped.draw(held.ctx, args({ sources: { v: supply } }));
    const tail = held.calls.slice(held.calls.map((c) => c.op).lastIndexOf('beginPath'));
    expect(tail.filter((c) => c.op === 'lineTo').map((c) => c.args)).toEqual([
      [100, 200],
      [100, 100],
      [400, 150],
      [400, 0],
    ]);
  });
});

describe('the piano roll (#11)', () => {
  const notes = indexNotes([
    { start: 0, end: 1, pitch: 60 },
    { start: 1, end: 2, pitch: 64, velocity: 0 },
    { start: 5, end: 6, pitch: 67 },
    { start: 0, end: 2, pitch: 90 },
  ]);
  it('draws the notes in view as rows of their pitch, coloured by it, velocity as brightness', () => {
    const r = new Renderer(rollSpec({ view: [0, 2], pitches: [59, 70], playhead: false, rows: false }));
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ sources: { notes }, width: 1000, height: 120 }));
    const rects = calls.filter((c) => c.op === 'fillRect');
    expect(rects.map((c) => c.style)).toEqual([pitchHex(60), pitchHex(64)]);
    expect(rects.map((c) => c.alpha)).toEqual([1, 0.35]);
    const [c, e] = rects.map((c) => c.args);
    // a row a semitone: E sits 4 rows above C, each a twelfth of the height, a pixel's gap between notes
    const row = r.geometry(1000, 120, 1).box.h / 12;
    expect(c![1]! - e![1]!).toBeCloseTo(4 * row, 5);
    expect(c![3]).toBeCloseTo(row - 1, 5);
    expect(e![0]).toBeGreaterThan(c![0]!);
  });
  it('colours each note by its group, a note of none in the beam, each group its own hue (decision 008)', () => {
    const r = new Renderer(rollSpec({ view: [0, 2], pitches: [59, 70], playhead: false, rows: false, colour: 'group' }));
    const { ctx, calls } = recorder();
    const grouped = indexNotes([
      { start: 0, end: 1, pitch: 60, group: 0 },
      { start: 0, end: 1, pitch: 62, group: 1 },
      { start: 1, end: 2, pitch: 64, group: 0 },
      { start: 1, end: 2, pitch: 65 },
    ]);
    r.draw(ctx, args({ sources: { notes: grouped }, width: 1000, height: 120 }));
    const styles = calls.filter((c) => c.op === 'fillRect').map((c) => c.style);
    expect(styles).toEqual([groupHex(0), groupHex(1), groupHex(0), LOOKS.amber!.tokens['--cell-ui-beam']]);
  });
  it('gives the first eight groups eight hues at least 30° apart', () => {
    const hues = Array.from({ length: 8 }, (_, g) => (210 + g * 137.508) % 360).sort((a, b) => a - b);
    const gaps = hues.map((h, i) => (i ? h - hues[i - 1]! : h + 360 - hues[hues.length - 1]!));
    expect(Math.min(...gaps)).toBeGreaterThan(30);
    expect(new Set(Array.from({ length: 8 }, (_, g) => groupHex(g))).size).toBe(8);
  });
  it('shades the black keys’ rows, five an octave', () => {
    const r = new Renderer(rollSpec({ view: [0, 2], pitches: [60, 71], playhead: false }));
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ sources: { notes: indexNotes([]) } }));
    expect(calls.filter((c) => c.op === 'fillRect').length).toBe(5);
  });
});

describe('a roll on placed rows (#56)', () => {
  /** The notes' fills: a shape's path filled, or a block's rectangle (the black keys' bands are the grid's). */
  const noteFills = (calls: ReturnType<typeof recorder>['calls']) =>
    calls.filter((c) => c.op === 'fill' || (c.op === 'fillRect' && c.style !== LOOKS.amber!.tokens['--cell-ui-grid']));
  const rows = [
    { row: 60, at: 0, size: 0.5 },
    { row: 62, at: 0.5, size: 0.5 },
    { row: 61, at: 0.35, size: 0.3, black: true },
  ];
  const notes = indexNotes([
    { start: 0, end: 1, pitch: 60, group: 0 },
    { start: 2, end: 3, pitch: 62, group: 1, outline: 0 },
    { start: 1, end: 2, pitch: 61, group: 2 },
  ]);
  const marks = { shapes: ['block', 'chevron', 'pill'] as const, outlines: ['#ff00aa'], order: [1, 0, 2], now: 1.5, past: 0.5, ahead: 0.4 };

  it('falls onto the keys: time up the box, each note over its key, in its group’s order, the time heard a line', () => {
    const r = new Renderer(rollSpec({ view: [0, 4], placed: { direction: 'down', marks: { ...marks, shapes: [...marks.shapes] } } }));
    const { ctx, calls } = recorder();
    r.draw(ctx, args({ width: 200, height: 100, sources: { notes, rows } }));
    const fills = noteFills(calls);
    // three notes, the lead's chevron (group 1) first as `order` asks, then the block, then the pill
    expect(fills.map((c) => c.style)).toEqual([pitchHex(62), pitchHex(60), pitchHex(61)]);
    // the block of C4, 0 to 1 s, at the foot of the left column, a rectangle; ended before the time heard: at half
    expect(fills[1]!.op).toBe('fillRect');
    expect(fills[1]!.args[0]).toBeCloseTo(0.5, 9);
    expect(fills[1]!.args[1]).toBeCloseTo(75, 9);
    expect(fills[1]!.alpha).toBeCloseTo(0.5, 9);
    // the chevron, not begun: filled at `ahead`
    expect(fills[0]!.alpha).toBeCloseTo(0.4, 9);
    // outlined in its player's colour, over a halo of the ground
    const strokes = calls.filter((c) => c.op === 'stroke').map((c) => c.style);
    expect(strokes).toContain('#ff00aa');
    expect(strokes.indexOf(LOOKS.amber!.tokens['--cell-ui-face'])).toBeLessThan(strokes.indexOf('#ff00aa'));
    // the time heard: a line across at 1.5 s of 4, in the marker
    const now = calls.filter((c) => c.op === 'moveTo').at(-1)!.args;
    expect(now[1]).toBeCloseTo(100 * (1 - 1.5 / 4), 9);
    // the black key's band shaded, a column over the seam
    expect(calls.some((c) => c.op === 'fillRect' && c.args[0] === 70 && c.args[2] === 60)).toBe(true);
  });

  it('runs across with the same rows down the side, and draws nothing of a row it isn’t given', () => {
    const r = new Renderer(rollSpec({ view: [0, 4], placed: { direction: 'across' } }));
    const { ctx, calls } = recorder();
    r.draw(
      ctx,
      args({
        width: 400,
        height: 100,
        sources: {
          notes: indexNotes([
            { start: 1, end: 2, pitch: 62 },
            { start: 1, end: 2, pitch: 64 },
          ]),
          rows,
        },
      }),
    );
    const fills = noteFills(calls);
    expect(fills).toHaveLength(1);
    expect(fills[0]!.args[0]).toBeCloseTo(100, 9);
    expect(fills[0]!.args[1]).toBeCloseTo(50.5, 9);
  });

  it('draws a note beyond the rows as a block at the edge it is beyond, given edges, and nothing without them', () => {
    const beyondNotes = indexNotes([
      { start: 1, end: 2, pitch: 70, group: 1 },
      { start: 1, end: 2, pitch: 50, group: 1 },
    ]);
    const drawn = (edges?: number) => {
      const r = new Renderer(rollSpec({ view: [0, 4], placed: { direction: 'down', marks: { shapes: ['block', 'chevron'], ...(edges ? { edges } : {}) } } }));
      const { ctx, calls } = recorder();
      r.draw(ctx, args({ width: 200, height: 100, sources: { notes: beyondNotes, rows } }));
      return calls;
    };
    expect(noteFills(drawn())).toHaveLength(0);
    const fills = noteFills(drawn(0.025));
    // blocks, not chevrons, the high one at the right edge (D4 lies right of C4), the low one at the left
    expect(fills.map((c) => c.op)).toEqual(['fillRect', 'fillRect']);
    expect(fills[0]!.args[0]).toBeCloseTo(195 + 0.5, 9);
    expect(fills[1]!.args[0]).toBeCloseTo(0.5, 9);
  });

  it('fills a note in its row’s colour over its group’s, and its group’s over the layer’s', () => {
    const r = new Renderer(rollSpec({ view: [0, 4], colour: 'pitch', placed: { direction: 'across', marks: { colours: ['#00aa00'], rowColours: new Map([[62, '#0000ff']]) } } }));
    const { ctx, calls } = recorder();
    r.draw(
      ctx,
      args({
        width: 400,
        height: 100,
        sources: {
          notes: indexNotes([
            { start: 0, end: 1, pitch: 60, group: 0 },
            { start: 1, end: 2, pitch: 62, group: 0 },
            { start: 2, end: 3, pitch: 61 },
          ]),
          rows,
        },
      }),
    );
    expect(noteFills(calls).map((c) => c.style)).toEqual(['#00aa00', '#0000ff', pitchHex(61)]);
  });

  it('draws a dot in the square at a hit’s start, and a ghost note faint', () => {
    const r = new Renderer(rollSpec({ view: [0, 4], placed: { direction: 'across', ticks: 'none', marks: { shapes: ['dot'], ghosts: 0.25 } } }));
    const { ctx, calls } = recorder();
    r.draw(
      ctx,
      args({
        width: 400,
        height: 100,
        sources: {
          notes: indexNotes([
            { start: 1, end: 2, pitch: 60, group: 0 },
            { start: 2, end: 3, pitch: 62, ghost: true },
          ]),
          rows,
        },
      }),
    );
    const arc = calls.find((c) => c.op === 'arc')!.args;
    // the row is 50 px high at 0 (inset 0.5 a side): a circle of 0.38 × 49 about the square's centre
    expect(arc[0]).toBeCloseTo(100 + 24.5, 9);
    expect(arc[1]).toBeCloseTo(0.5 + 24.5, 9);
    expect(arc[2]).toBeCloseTo(0.38 * 49, 9);
    expect(noteFills(calls).map((c) => c.alpha)[1]).toBeCloseTo(0.25, 9);
    // a grid counted in steps: its time side unlabelled, a roll's in seconds
    expect(rollSpec({ view: [0, 4], placed: { direction: 'across', ticks: 'none' } }).frame.x.ticks).toBe('none');
    expect(rollSpec({ view: [0, 4], placed: { direction: 'across' } }).frame.x.ticks).toBeUndefined();
  });
});

describe('the tuner’s needle (#12)', () => {
  const tokens = LOOKS.flat!.tokens;
  it('shades the band in tune and draws the needle at the cents, in the core in tune and the warning out of it', () => {
    const r = new Renderer(tunerSpec({ band: 3 }));
    const strokes = (cents: number | undefined) => {
      const { ctx, calls } = recorder();
      r.draw(ctx, args({ sources: { cents }, tokens, width: 1000, height: 100 }));
      const band = calls.filter((c) => c.op === 'fillRect');
      expect(band).toHaveLength(1);
      expect(band[0]!.args[2]).toBeCloseTo((6 / 100) * 1000, 5);
      return calls.filter((c) => c.op === 'stroke').map((c) => c.style);
    };
    expect(strokes(undefined)).toEqual([]);
    expect(strokes(2)).toEqual([tokens['--cell-ui-beam-core']]);
    expect(strokes(-20)).toEqual([tokens['--cell-ui-warn']]);
    expect(strokes(80)).toEqual([tokens['--cell-ui-warn']]);
  });
});
