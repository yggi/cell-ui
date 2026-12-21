// Decision 002's renderer: a spec's layers read from their sources and drawn as marks through the frame's
// projection, on any 2D context (so it can move to an OffscreenCanvas in a worker: decision 004), with the look's
// beam (decision 003). Nothing is allocated a frame once the buffers have their sizes.

import { fraction, place, project, unwrapped, valueAt, type Box, type Placed, type UnitContext } from '../dsp/axis';
import { bandCentres, dbBandsInto, logBandsInto } from '../dsp/bands';
import { Spectra } from '../dsp/fft';
import { Ballistics, amplitudeOf } from '../dsp/level';
import { peakColumns, peakPyramid, type PeakPyramid } from '../dsp/peaks';
import { estimatePitch } from '../dsp/pitch';
import { groupHex, midiOf, pitchHex, pitchTable } from '../dsp/pitch-colour';
import { check, type Layer, type PlotSpec } from '../dsp/plot';
import { rampTable, rgbOf } from '../dsp/ramp';
import { Forks, type ForkOptions } from '../dsp/forks';
import { MEMORY_SIDE, Phosphor, phosphorTable } from '../dsp/phosphor';
import { eachVisible, type NoteIndex } from '../dsp/notes';
import { foldOctaves, type Spectrogram } from '../dsp/spectrogram';
import { triggerAt } from '../dsp/trigger';
import { SHAPE_MIN, beyond, dotIn, markPoints, noteRect, rollLayout, timeAt, type RollLayout, type RowPlace } from '../dsp/roll';
import type { Supply, SpectrumSupply, TraceSupply } from './supply';
import type { Tap } from './tap';
import { lookOf, type Look, type Token } from './tokens';

/** A recorded take, its channels at one rate. */
export interface Take {
  readonly channels: readonly Float32Array[];
  readonly sampleRate: number;
  /**
   * Each channel's min and max a block, made before (an app's kept peaks): a waveform reads them rather than make its
   * own in one pass over the take, which is 60 ms for 300 s at 48 kHz. Ignored where their count doesn't fit the channel.
   */
  readonly peaks?: readonly (TakePeaks | undefined)[];
}

/** A channel's min and max a block of `block` samples, as `peakPyramid` makes them. */
export interface TakePeaks {
  readonly block: number;
  readonly min: Float32Array;
  readonly max: Float32Array;
}

/** What `<Plot sources={…}>` maps a layer's `source` to. */
export type Source = Tap | Take | Spectrogram | NoteIndex | Supply<unknown> | readonly RowPlace[] | number | (() => number) | undefined;

/** The part of a 2D context the renderer uses: a canvas's, an OffscreenCanvas's, or a test's recorder. */
export type Ctx = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'stroke'
  | 'fill'
  | 'fillRect'
  | 'clearRect'
  | 'fillText'
  | 'save'
  | 'restore'
  | 'drawImage'
  | 'createLinearGradient'
  | 'createConicGradient'
  | 'arc'
  | 'rect'
  | 'setLineDash'
> & {
  imageSmoothingEnabled: boolean;
  strokeStyle: unknown;
  fillStyle: unknown;
  lineWidth: number;
  globalAlpha: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
};

/** Which readings this renderer draws; the rest of decision 002's table lands with #8 and #9. */
export const DRAWN = ['wave', 'peaks', 'playhead', 'level', 'threshold', 'spectrum', 'pitch', 'spectra', 'spectrogram', 'cwt', 'xy', 'forks', 'events', 'cents', 'trace'] as const;

/** Where a level meter's bars turn hot, dBFS: 3 dB under full scale. */
export const HOT_DB = -3;

/** How often a pitch needle is estimated, ms. */
export const PITCH_EVERY = 100;

/** How far behind a scrolled image may catch up, ms, before it marks the gap instead (decision 004). */
export const CATCH_UP = 100;

/** An image a layer keeps: its pixels, and where it is drawn from. */
interface Img {
  data: Uint8ClampedArray<ArrayBuffer>;
  w: number;
  h: number;
  /** What it is an image of: a spectrogram's levels, or the waterfall's size. */
  of: unknown;
  surface?: Surface | undefined;
  pixels?: ImageData | undefined;
  /** Columns coloured so far (a spectrogram's). */
  coloured: number;
}

interface Surface {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
}

/** A canvas off the screen to keep an image on; none where there is no canvas (a test). */
function surfaceOf(w: number, h: number): Surface | undefined {
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : typeof document !== 'undefined'
        ? Object.assign(document.createElement('canvas'), { width: w, height: h })
        : undefined;
  const ctx = canvas?.getContext('2d') as Surface['ctx'] | null | undefined;
  return canvas && ctx ? { canvas, ctx } : undefined;
}

/** A CSS colour as RGB, for `#rgb`, `#rrggbb`, `rgb()` and `rgba()`; `fallback` for anything else. */
export function rgbOfCss(css: string, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(css.trim());
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  try {
    return rgbOf(css);
  } catch {
    return fallback;
  }
}

/**
 * A colour for every band at every level (bands × 256, RGB): by the band's pitch, from the face at silence to the
 * pitch's colour and on toward white at full scale (decision 003), or the look's ramp, the same for every band.
 */
export function toneTable(bands: number, lowHz: number, perOctave: number, colour: 'pitch' | 'ramp', tokens: Record<Token, string>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(bands * 256 * 3);
  if (colour === 'ramp') {
    const ramp = rampTable([0, 1, 2, 3, 4].map((i) => tokens[`--cell-ui-ramp-${i}` as Token]));
    for (let b = 0; b < bands; b++) out.set(ramp, b * 768);
    return out;
  }
  const face = rgbOfCss(tokens['--cell-ui-face']);
  const low = midiOf(lowHz);
  const hues = pitchTable(low, low + (12 * (bands - 1)) / perOctave, bands, 'smooth');
  for (let b = 0; b < bands; b++)
    for (let v = 0; v < 256; v++) {
      const f = v / 255;
      for (let c = 0; c < 3; c++) {
        const hue = hues[b * 3 + c]!;
        out[b * 768 + v * 3 + c] = f < 0.75 ? face[c]! + (hue - face[c]!) * (f / 0.75) ** 1.4 : hue + (255 - hue) * ((f - 0.75) / 0.25) * 0.7;
      }
    }
  return out;
}

/** The readings whose afterglow is kept as traces, at most this many. */
const TRAIL = 24;

interface Trace {
  ys: Float32Array;
  n: number;
  /** ms since it was drawn. */
  age: number;
}

interface LayerState {
  buf?: Float32Array<ArrayBuffer>;
  traces?: Trace[];
  /** The newest trace's slot. */
  head?: number;
  lastSample?: number;
  out?: Float32Array<ArrayBuffer>;
  spectra?: Spectra;
  /** What the bands were made for, so they are made again only when it changes. */
  bandsKey?: string;
  centres?: Float64Array;
  db?: Float64Array;
  folded?: Float64Array;
  hold?: Float64Array;
  held?: Float64Array;
  paint?: { key: string; style: unknown };
  tones?: { key: string; table: Uint8ClampedArray };
  image?: Img;
  /** A supply's count and clears when last read (#55): nothing is read again while they stand. */
  counted?: number;
  cleared?: number;
  /** The supply's count and reading the bands were last laid from. */
  read?: number;
  readOf?: unknown;
  /** ms owed to a scrolled image, or since the pitch was last estimated. */
  owed?: number;
  pitch?: { hz: number } | undefined;
  /** A roll's colour for each MIDI note, made once. */
  colours?: string[];
  /** A placed roll's layout, made again when its rows or its view change. */
  layout?: RollLayout;
  rowsOf?: readonly RowPlace[];
  /** A roll's colour for each group, made as a group is first drawn. */
  groups?: string[];
  /** A figure's: the forks, its memory (and p7's flash), its points this frame, where its beam was last. */
  forks?: Forks;
  figure?: Figure;
}

interface Figure {
  memory: Phosphor;
  flash?: Phosphor;
  /** The points this frame in the frame's units (an `xy` layer's), device px, and memory px. */
  xy: Float32Array;
  pts: Float32Array;
  /** Each fresh segment's dwell bucket. */
  bucket: Uint8Array;
  mem: Float32Array;
  /** Where the beam ended last frame, device px and memory px; none when the figure starts over. */
  head?: [number, number] | undefined;
  memHead?: [number, number] | undefined;
  surface?: Surface | undefined;
  pixels?: ImageData | undefined;
  tables?: { key: string; glow: Uint8ClampedArray; flash?: Uint8ClampedArray };
}

/** At most this many points of a figure a frame. */
const FIGURE_POINTS = 840;
/** How a figure's fresh segments are sorted by dwell: 8 brightness buckets, each one path (decision 003). */
const DWELL_BUCKETS = 8;
/** A figure's light a second of beam: a still spot fills its pixel at once, a figure of a few thousand px a frame settles near 1. */
const DWELL_LIGHT = 1500;

const isTap = (s: Source): s is Tap => typeof s === 'object' && s !== null && 'read' in s;
const isSupply = (s: Source): s is Supply<unknown> => typeof s === 'object' && s !== null && 'latest' in s && 'count' in s;
const isTake = (s: Source): s is Take => typeof s === 'object' && s !== null && 'channels' in s && Array.isArray((s as Take).channels);
const isGrid = (s: Source): s is Spectrogram => typeof s === 'object' && s !== null && 'levels' in s;
const isNotes = (s: Source): s is NoteIndex => typeof s === 'object' && s !== null && 'order' in s && 'starts' in s;
const valueOf = (s: Source): number | undefined => (typeof s === 'function' ? s() : typeof s === 'number' ? s : undefined);

/** A frame's resolved geometry: its axes placed, its box in device pixels. */
export interface Geometry {
  x: Placed;
  y: Placed;
  box: Box;
  dpr: number;
  /** Cartesian, neither axis wrapped nor log: values map to pixels linearly in their own units. */
  linear: boolean;
}

export interface DrawArgs {
  width: number;
  height: number;
  dpr: number;
  /** ms since this view last drew. */
  dt: number;
  sources: Record<string, Source>;
  tokens: Record<Token, string>;
  /** The ladder's rung (decision 004). */
  rung: number;
  /** Fixes `auto` ranges and gives units their context. */
  context?: UnitContext;
  /** Who blooms the beam where the look glows (decision 003): its own passes (`stroke`, the default), or `Plot`'s CSS blur, or nothing. */
  bloom?: 'stroke' | 'css' | 'none';
}

export class Renderer {
  readonly spec: PlotSpec;
  readonly refusals: { layer: number; why: string }[];
  readonly look: Look;
  private readonly states: LayerState[];
  private readonly meters = new Map<Tap, { gain: number; meters: Ballistics[]; stepped: number }>();
  private readonly pyramids = new WeakMap<Float32Array, PeakPyramid>();
  private frameNo = 0;
  /** This frame's bloom, as `DrawArgs` gave it. */
  private bloom: DrawArgs['bloom'] = 'stroke';
  private meterBuf: Float32Array<ArrayBuffer> = new Float32Array(0);

  constructor(spec: PlotSpec) {
    this.spec = spec;
    this.look = lookOf(spec.look);
    const refused = check(spec);
    for (const [i, layer] of spec.layers.entries())
      if (refused.some((r) => r.layer === i)) continue;
      else if (!(DRAWN as readonly string[]).includes(layer.reading)) refused.push({ layer: i, why: `${layer.reading} is not drawn yet` });
      else if (layer.mark === 'image' && spec.frame.projection !== 'cartesian') refused.push({ layer: i, why: `an image is drawn on a cartesian frame only, for now (#8)` });
    this.refusals = refused;
    this.states = spec.layers.map(() => ({}));
  }

  /** The frame's geometry for a canvas of this size: what a pointer is mapped back through. */
  geometry(width: number, height: number, dpr: number, context: UnitContext = {}): Geometry {
    const { x, y } = this.spec.frame;
    const range = (a: typeof x, fallback: [number, number]): [number, number] => (Array.isArray(a.range) ? a.range : fallback);
    return {
      x: place(x, range(x, [0, 1]), context),
      y: place(y, range(y, [0, 1]), context),
      box: { x: 0, y: 0, w: width, h: height },
      dpr,
      linear: this.spec.frame.projection === 'cartesian' && !x.wrap && !y.wrap && !x.log && !y.log,
    };
  }

  /** Draw one frame. */
  draw(ctx: Ctx, a: DrawArgs): void {
    this.frameNo++;
    this.bloom = a.bloom ?? 'stroke';
    const g = this.geometry(a.width, a.height, a.dpr, a.context);
    ctx.clearRect(0, 0, a.width, a.height);
    for (const [i, layer] of this.spec.layers.entries()) {
      if (this.refusals.some((r) => r.layer === i)) continue;
      const source = a.sources[layer.source];
      this.layer(ctx, g, layer, this.states[i]!, source, a);
    }
    if (a.rung >= 4) {
      ctx.fillStyle = a.tokens['--cell-ui-ink'];
      ctx.globalAlpha = 1;
      ctx.font = `${11 * a.dpr}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('held', a.width - 6 * a.dpr, 6 * a.dpr);
    }
  }

  private pt(g: Geometry, vx: number, vy: number): [number, number] {
    // The common case, a cartesian frame on linear, unwrapped axes: one multiply-add a coordinate.
    if (g.linear) return [g.box.x + ((vx - g.x.lo) / (g.x.hi - g.x.lo)) * g.box.w, g.box.y + (1 - (vy - g.y.lo) / (g.y.hi - g.y.lo)) * g.box.h];
    return project(this.spec.frame.projection, g.box, fraction(g.x, vx), fraction(g.y, vy), unwrapped(g.x, vx));
  }

  /** A stroke in the look's beam: three passes with a hot core where the look glows (off from the ladder's third rung). */
  private beam(ctx: Ctx, path: () => void, colour: unknown, core: string, w: number, rung: number, alpha = 1, bloom: DrawArgs['bloom'] = this.bloom): void {
    // Round joins only on the newest trace: on a faded one they cost the raster and show nothing.
    const fresh = alpha === 1;
    ctx.lineCap = fresh ? 'round' : 'butt';
    ctx.lineJoin = fresh ? 'round' : 'bevel';
    if (this.look.glow && rung < 3 && bloom === 'stroke') {
      ctx.strokeStyle = colour;
      for (const [width, a] of [
        [3.4, 0.09],
        [1.9, 0.2],
      ] as const) {
        ctx.globalAlpha = a * alpha;
        ctx.lineWidth = w * width;
        path();
        ctx.stroke();
      }
      ctx.strokeStyle = core;
    } else ctx.strokeStyle = colour;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = w;
    path();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private layer(ctx: Ctx, g: Geometry, layer: Layer, s: LayerState, source: Source, a: DrawArgs): void {
    const t = a.tokens;
    const w = 1.5 * a.dpr;
    switch (layer.reading) {
      case 'wave': {
        if (!isTap(source)) return;
        const [t0, t1] = [g.x.lo, g.x.hi];
        const n = Math.max(2, Math.round((t1 - t0) * source.sampleRate));
        const triggered = layer.options?.triggered !== false;
        const need = triggered ? n * 2 : n;
        if (s.buf?.length !== need) s.buf = new Float32Array(need);
        source.read(s.buf, Number(layer.options?.channel ?? 0));
        let start = n;
        if (triggered) {
          const at = triggerAt(s.buf, { from: 0, to: n });
          start = at < 0 ? n : at;
        }
        // The trace: n samples from `start`, interpolated at the fractional trigger.
        // As many traces as stay above 2 % at this frame rate (ln 50 ≈ 3.9 τ), at most TRAIL; 8 from the ladder's second rung.
        const tau = layer.memory?.kind === 'decay' ? layer.memory.tau : 0;
        const slots = tau > 0 ? Math.min(a.rung >= 2 ? 8 : TRAIL, 1 + Math.ceil((3.9 * tau) / Math.max(a.dt, 16))) : 1;
        s.traces ??= [];
        s.head = ((s.head ?? -1) + 1) % slots;
        for (const tr of s.traces) tr.age += a.dt;
        let tr = s.traces[s.head];
        if (!tr || tr.ys.length !== n) s.traces[s.head] = tr = { ys: new Float32Array(n), n, age: 0 };
        tr.age = 0;
        const i0 = Math.floor(start);
        const f = start - i0;
        for (let i = 0; i < n; i++) tr.ys[i] = (s.buf[i0 + i] ?? 0) * (1 - f) + (s.buf[i0 + i + 1] ?? 0) * f;
        if (s.traces.length > slots) s.traces.length = slots;
        // Oldest first, each faded by its age, so the newest lies on top.
        for (let k = 1; k <= s.traces.length; k++) {
          const old = s.traces[(s.head + k) % s.traces.length]!;
          const alpha = old === tr ? 1 : tau > 0 ? Math.exp(-old.age / tau) : 0;
          if (alpha < 0.02) continue;
          this.beam(
            ctx,
            () => this.polyline(ctx, g, old.ys, old.n, t0, (t1 - t0) / (old.n - 1), a.rung),
            old === tr ? t['--cell-ui-beam'] : t['--cell-ui-afterglow'],
            t['--cell-ui-beam-core'],
            w,
            a.rung,
            old === tr ? 1 : alpha * 0.8,
          );
        }
        return;
      }
      case 'peaks': {
        if (!isTake(source)) return;
        const channel = source.channels[Number(layer.options?.channel ?? 0)] ? Number(layer.options?.channel ?? 0) : 0;
        const data = source.channels[channel];
        if (!data) return;
        let p = this.pyramids.get(data);
        if (!p) this.pyramids.set(data, (p = pyramidOf(data, source.peaks?.[channel])));
        // A column a CSS pixel: finer is lost on the eye and doubles the work at DPR 2.
        const cols = Math.max(1, Math.round(g.box.w / a.dpr / (a.rung >= 2 ? 2 : 1)));
        if (s.out?.length !== cols * 2) s.out = new Float32Array(cols * 2);
        const from = g.x.lo * source.sampleRate;
        const to = g.x.hi * source.sampleRate;
        peakColumns(p, from, to, cols, s.out);
        const out = s.out;
        const dx = (g.x.hi - g.x.lo) / cols;
        ctx.beginPath();
        for (let c = 0; c < cols; c++) {
          const [x, y] = this.pt(g, g.x.lo + (c + 0.5) * dx, out[c * 2 + 1]!);
          if (c) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        for (let c = cols - 1; c >= 0; c--) {
          const [x, y] = this.pt(g, g.x.lo + (c + 0.5) * dx, out[c * 2]!);
          ctx.lineTo(x, y + a.dpr); // a hairline where min and max meet, so silence still shows
        }
        ctx.closePath();
        ctx.fillStyle = t['--cell-ui-beam'];
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.globalAlpha = 1;
        return;
      }
      case 'playhead': {
        const v = valueOf(source);
        if (v === undefined || v < g.x.lo || v > g.x.hi) return;
        this.needle(ctx, g, 'x', v, t['--cell-ui-beam-core'], a.dpr);
        return;
      }
      case 'cents': {
        // The band in tune shaded about 0, then the needle: the beam's core in it, the warning colour outside.
        const band = Number(layer.options?.band ?? 3);
        const [x0, y0] = this.pt(g, -band, g.y.hi);
        const [x1, y1] = this.pt(g, band, g.y.lo);
        ctx.fillStyle = t['--cell-ui-grid'];
        ctx.globalAlpha = 0.5;
        ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.globalAlpha = 1;
        const v = valueOf(source);
        if (v === undefined) return;
        const at = Math.max(g.x.lo, Math.min(g.x.hi, v));
        this.needle(ctx, g, 'x', at, Math.abs(v) <= band ? t['--cell-ui-beam-core'] : t['--cell-ui-warn'], a.dpr);
        return;
      }
      case 'threshold': {
        const v = valueOf(source);
        if (v === undefined) return;
        this.needle(ctx, g, 'y', v, t['--cell-ui-warn'], a.dpr, 'dBFS');
        return;
      }
      case 'spectrum': {
        if (!isTap(source) && !isSupply(source)) return;
        const fold = layer.options?.fold12 === true;
        const floor = Math.min(g.y.lo, g.y.hi);
        const ys = this.bands(s, source, layer, fold ? 24 : 48, floor);
        let n = ys.length;
        let xs: (i: number) => number = (i) => s.centres![i]!;
        let values = ys;
        if (fold) {
          // One octave, from C round to C again, so the curve closes.
          s.folded = foldOctaves(ys, 24, s.folded?.length === 25 ? s.folded : new Float64Array(25), floor);
          s.folded[24] = s.folded[0]!;
          values = s.folded;
          n = 25;
          xs = (i) => i / 2;
        }
        if (layer.memory?.kind === 'hold') {
          const { ms, fall = 99 } = layer.memory;
          if (s.hold?.length !== n) ((s.hold = new Float64Array(n).fill(floor)), (s.held = new Float64Array(n)));
          for (let i = 0; i < n; i++) {
            if (values[i]! >= s.hold[i]!) ((s.hold[i] = values[i]!), (s.held![i] = 0));
            else if ((s.held![i]! += a.dt) > ms) s.hold[i] = Math.max(values[i]!, s.hold[i]! - (fall * a.dt) / 1000);
          }
        }
        const paint = layer.colour === 'pitch' ? this.pitchPaint(ctx, g, s, fold, t['--cell-ui-beam']) : t['--cell-ui-beam'];
        const curve = (v: Float64Array, close: boolean) => {
          ctx.beginPath();
          for (let i = 0; i < n; i++) {
            const [x, y] = this.pt(g, xs(i), Math.max(floor, v[i]!));
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          if (!close) return;
          for (let i = n - 1; i >= 0; i--) {
            const [x, y] = this.pt(g, xs(i), floor);
            ctx.lineTo(x, y);
          }
          ctx.closePath();
        };
        if (layer.mark === 'area') {
          ctx.fillStyle = paint;
          ctx.globalAlpha = 0.5;
          curve(values, true);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        this.beam(ctx, () => curve(values, false), paint, t['--cell-ui-beam-core'], w, a.rung);
        if (s.hold) {
          ctx.strokeStyle = t['--cell-ui-ink'];
          ctx.globalAlpha = 0.7;
          ctx.lineWidth = a.dpr;
          curve(s.hold, false);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        return;
      }
      case 'pitch': {
        if (!isTap(source)) return;
        // Estimated at most every 100 ms and held between: a needle read at 10 Hz is as legible, and a millisecond cheaper a frame.
        s.owed = (s.owed ?? Infinity) + a.dt;
        if (s.owed >= PITCH_EVERY) {
          s.owed = 0;
          if (s.buf?.length !== 2048) s.buf = new Float32Array(2048);
          source.read(s.buf, Number(layer.options?.channel ?? 0));
          s.pitch = estimatePitch(s.buf, source.sampleRate, { minClarity: 0.8 });
        }
        const found = s.pitch;
        if (!found || g.x.axis.unit !== 'Hz') return;
        const f = fraction(g.x, found.hz);
        if (f < 0 || f > 1) return;
        this.needle(ctx, g, 'x', found.hz, t['--cell-ui-beam-core'], a.dpr);
        return;
      }
      case 'events': {
        if (!isNotes(source)) return;
        if (layer.options?.rows === 'placed') {
          const rows = a.sources.rows;
          if (Array.isArray(rows)) this.placedRoll(ctx, g, layer, s, source, rows as readonly RowPlace[], a);
          return;
        }
        const lo = Math.min(g.y.lo, g.y.hi);
        const hi = Math.max(g.y.lo, g.y.hi);
        // the black keys' rows shaded, so a pitch is read across the roll (a semitone a row, on a midi axis)
        if (layer.options?.rows !== false && g.linear && g.y.axis.unit === 'midi') {
          ctx.fillStyle = t['--cell-ui-grid'];
          ctx.globalAlpha = 0.35;
          for (let p = Math.ceil(lo - 0.5); p <= Math.floor(hi + 0.5); p++) {
            if (![1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12)) continue;
            const [, y0] = this.pt(g, g.x.lo, p + 0.5);
            const [, y1] = this.pt(g, g.x.lo, p - 0.5);
            ctx.fillRect(g.box.x, y0, g.box.w, y1 - y0);
          }
          ctx.globalAlpha = 1;
        }
        const colours = (s.colours ??= Array.from({ length: 128 }, (_, p) => pitchHex(p)));
        const byPitch = layer.colour === 'pitch';
        const byGroup = layer.colour === 'group';
        const groups = (s.groups ??= []);
        const gap = a.dpr;
        const dots = layer.mark === 'dots';
        if (!byPitch) ctx.fillStyle = t['--cell-ui-beam'];
        eachVisible(source, g.x.lo, g.x.hi, lo - 0.5, hi + 0.5, (_i, n) => {
          if (byPitch) ctx.fillStyle = colours[Math.max(0, Math.min(127, Math.round(n.pitch)))]!;
          else if (byGroup) ctx.fillStyle = n.group === undefined ? t['--cell-ui-beam'] : (groups[n.group] ??= groupHex(n.group));
          ctx.globalAlpha = 0.35 + 0.65 * (n.velocity ?? 1);
          if (dots) {
            const [x, y] = this.pt(g, n.start, n.pitch);
            ctx.fillRect(x - 2 * a.dpr, y - 2 * a.dpr, 4 * a.dpr, 4 * a.dpr);
          } else if (g.linear) {
            const [x0, y0] = this.pt(g, Math.max(n.start, g.x.lo), n.pitch + 0.5);
            const [x1, y1] = this.pt(g, Math.min(n.end, g.x.hi), n.pitch - 0.5);
            ctx.fillRect(x0, y0 + gap / 2, Math.max(a.dpr, x1 - x0 - gap), Math.max(a.dpr, y1 - y0 - gap));
          } else {
            // a projection that bends: the note's four corners joined, its long sides in steps so they follow the frame
            const t0 = Math.max(n.start, g.x.lo);
            const t1 = Math.min(n.end, g.x.hi);
            const steps = 6;
            ctx.beginPath();
            for (let k = 0; k <= steps; k++) {
              const [x, y] = this.pt(g, t0 + ((t1 - t0) * k) / steps, n.pitch + 0.45);
              if (k) ctx.lineTo(x, y);
              else ctx.moveTo(x, y);
            }
            for (let k = steps; k >= 0; k--) {
              const [x, y] = this.pt(g, t0 + ((t1 - t0) * k) / steps, n.pitch - 0.45);
              ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;
        return;
      }
      case 'xy':
      case 'forks': {
        if (!isTap(source)) return;
        const f = (s.figure ??= this.figureOf(g, a));
        if (f.memory.w !== Math.min(MEMORY_SIDE, Math.max(1, Math.round(g.box.w / a.dpr))) || f.memory.h !== Math.min(MEMORY_SIDE, Math.max(1, Math.round(g.box.h / a.dpr))))
          Object.assign(f, this.figureOf(g, a));
        // Only the samples the time since the last frame covers; past CATCH_UP the figure starts over (decision 004).
        const gap = a.dt > CATCH_UP;
        const n = Math.max(1, Math.min(Math.round((source.sampleRate * (gap ? 1000 / 60 : a.dt)) / 1000), Math.round((source.sampleRate * CATCH_UP) / 1000)));
        if (s.buf?.length !== n) s.buf = new Float32Array(n);
        const channel = Number(layer.options?.channel ?? 0);
        source.read(s.buf, channel);
        let count: number;
        let quiet = false;
        if (layer.reading === 'forks') {
          const o = this.forkOptions(layer, source.sampleRate);
          s.forks ??= new Forks();
          s.out ??= new Float32Array(FIGURE_POINTS * 2);
          count = s.forks.run(s.buf, a.dt, o, s.out);
          quiet = s.forks.quiet;
          if (s.forks.restarted) f.head = f.memHead = undefined;
        } else {
          // Left across, right up: the newest n samples of each, decimated to at most FIGURE_POINTS.
          if (s.lastSample === undefined || gap) f.head = f.memHead = undefined;
          s.lastSample = 1;
          if (s.out?.length !== n) s.out = new Float32Array(n);
          source.read(s.out, source.channels > 1 ? channel + 1 : channel);
          const dec = Math.max(1, Math.ceil(n / FIGURE_POINTS));
          const gain = Number(layer.options?.gain ?? 1);
          count = 0;
          for (let i = 0; i < n; i += dec, count++) ((f.xy[count * 2] = s.buf[i]! * gain), (f.xy[count * 2 + 1] = s.out[i]! * gain));
        }
        this.figure(ctx, g, f, layer.reading === 'forks' ? s.out! : f.xy, count, layer, a, quiet);
        return;
      }
      case 'trace': {
        if (!isSupply(source)) return;
        const r = (source as TraceSupply).latest;
        if (!r) return;
        const n = Math.min(r.t.length, r.v.length);
        const steps = layer.options?.steps === true;
        const path = () => {
          ctx.beginPath();
          let open = false;
          let last = 0;
          for (let i = 0; i < n; i++) {
            const v = r.v[i]!;
            if (Number.isNaN(v)) {
              open = false;
              continue;
            }
            const [x, y] = this.pt(g, r.t[i]!, v);
            if (!open) ctx.moveTo(x, y);
            else if (steps) (ctx.lineTo(x, last), ctx.lineTo(x, y));
            else ctx.lineTo(x, y);
            open = true;
            last = y;
          }
        };
        this.beam(ctx, path, t['--cell-ui-beam'], t['--cell-ui-beam-core'], w, a.rung);
        return;
      }
      case 'spectra': {
        if (!isTap(source) && !isSupply(source)) return;
        const rowMs = Number(layer.options?.rowMs ?? 40);
        const rows = Math.max(2, Math.round((layer.memory?.kind === 'scroll' ? layer.memory.ms : 8000) / rowMs));
        const floor = Array.isArray(layer.z?.range) ? layer.z.range[0] : -90;
        const per = 24;
        // A tap's bands are read only when a row is due; a supply's row is each reading it brings (#55), and a supply
        // cleared clears the image. Their centres are needed for where the image lies.
        let due: number;
        if (isSupply(source)) {
          const cleared = source.cleared ?? 0;
          if (s.cleared !== cleared) {
            s.cleared = cleared;
            delete s.image;
          }
          due = s.counted === undefined ? (source.latest ? 1 : 0) : Math.max(0, source.count - s.counted);
          if (!source.latest) due = 0;
          s.counted = source.count;
        } else {
          const owed = (s.owed ?? 0) + a.dt;
          due = Math.floor(owed / rowMs);
          s.owed = owed - due * rowMs;
        }
        const ys = due > 0 || !s.centres ? this.bands(s, source, layer, per, floor) : s.db!;
        const bands = ys.length;
        const tones = this.tones(s, bands, s.centres![0]!, per, layer.colour === 'ramp' ? 'ramp' : 'pitch', t);
        let img = s.image;
        if (!img || img.w !== bands || img.h !== rows || img.of !== tones) {
          img = s.image = { data: new Uint8ClampedArray(bands * rows * 4), w: bands, h: rows, of: tones, coloured: 0 };
          for (let i = 0; i < bands * rows; i++) ((img.data[i * 4] = tones[0]!), (img.data[i * 4 + 1] = tones[1]!), (img.data[i * 4 + 2] = tones[2]!), (img.data[i * 4 + 3] = 255));
          this.upload(img);
        }
        if (due > 0) {
          // A gap the image can't catch up on (a hidden tab, a stall) is marked by a row of ink, not stretched.
          const gap = isTap(source) && due * rowMs > CATCH_UP + rowMs;
          const fresh = Math.min(rows, gap ? 2 : due);
          const stride = bands * 4;
          img.data.copyWithin(fresh * stride, 0, (rows - fresh) * stride);
          const span = (floor === 0 ? 1 : -floor) / 255;
          for (let b = 0; b < bands; b++) {
            const v = Math.max(0, Math.min(255, Math.round((ys[b]! - floor) / span)));
            const k = b * 768 + v * 3;
            for (let r = 0; r < fresh; r++) {
              const o = r * stride + b * 4;
              img.data[o] = tones[k]!;
              img.data[o + 1] = tones[k + 1]!;
              img.data[o + 2] = tones[k + 2]!;
            }
          }
          if (gap) {
            const ink = rgbOfCss(t['--cell-ui-ink'], [128, 128, 128]);
            for (let b = 0; b < bands; b++) img.data.set(ink, stride + b * 4);
          }
          this.upload(img);
        }
        if (!img.surface) return;
        const half = 2 ** (0.5 / per);
        const [x0] = this.pt(g, s.centres![0]! / half, 0);
        const [x1] = this.pt(g, s.centres![bands - 1]! * half, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img.surface.canvas, 0, 0, img.w, img.h, x0, g.box.y, x1 - x0, g.box.h);
        return;
      }
      case 'spectrogram':
      case 'cwt': {
        // A scalogram is a grid on the spectrogram's bands, drawn alike (yggi/cell-ui#9).
        if (!isGrid(source) || !source.ready) return;
        const tones = this.tones(s, source.bands, source.lowHz, source.perOctave, layer.colour === 'ramp' ? 'ramp' : 'pitch', t);
        let img = s.image;
        if (!img || img.of !== source.levels || s.tones?.table !== tones) {
          img = s.image = { data: new Uint8ClampedArray(source.columns * source.bands * 4), w: source.columns, h: source.bands, of: source.levels, coloured: 0 };
        }
        if (img.coloured < source.ready) {
          const { bands, levels } = source;
          for (let c = img.coloured; c < source.ready; c++)
            for (let b = 0; b < bands; b++) {
              const k = b * 768 + levels[c * bands + b]! * 3;
              const o = ((bands - 1 - b) * img.w + c) * 4; // the highest band on the top row
              img.data[o] = tones[k]!;
              img.data[o + 1] = tones[k + 1]!;
              img.data[o + 2] = tones[k + 2]!;
              img.data[o + 3] = 255;
            }
          this.upload(img, img.coloured, source.ready);
          img.coloured = source.ready;
        }
        if (!img.surface) return;
        // Column c is centred on sample start + c · hop, so it spans c ± ½ in columns.
        const col = (sec: number) => (sec * source.sampleRate - source.start) / source.hop + 0.5;
        const c0 = Math.max(0, col(g.x.lo));
        const c1 = Math.min(source.ready, col(g.x.hi));
        if (c1 <= c0) return;
        const sec = (c: number) => (source.start + (c - 0.5) * source.hop) / source.sampleRate;
        const half = 2 ** (0.5 / source.perOctave);
        const top = source.lowHz * 2 ** ((source.bands - 1) / source.perOctave) * half;
        const [x0, y0] = this.pt(g, sec(c0), top);
        const [x1, y1] = this.pt(g, sec(c1), source.lowHz / half);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img.surface.canvas, c0, 0, c1 - c0, img.h, x0, y0, x1 - x0, y1 - y0);
        return;
      }
      case 'level': {
        if (!isTap(source)) return;
        const gainDb = valueOf(a.sources[String(layer.options?.gain ?? 'gain')]) ?? 0;
        const m = this.meter(source, a, gainDb);
        const floor = g.y.axis.unit === 'dBFS' ? Math.min(g.y.lo, g.y.hi) : -90;
        const ofPeak = layer.options?.of === 'peak';
        for (let c = 0; c < m.length; c++) {
          const st = m[c]!.state;
          const db = layer.memory?.kind === 'hold' ? st.holdDb : ofPeak ? st.peakDb : st.db;
          const over = db >= -0.1 || st.clips > 0;
          if (layer.mark === 'bars') {
            // In zones when the layer names its threshold: the beam's colour up to it, the warning's over it, hot from
            // HOT_DB, so how near a take is to clipping reads at a glance.
            const zoneAt = layer.options?.zones === undefined ? undefined : valueOf(a.sources[String(layer.options.zones)]);
            const segments: [number, number, string][] =
              zoneAt === undefined
                ? [[floor, db, t['--cell-ui-beam']]]
                : [
                    [floor, Math.min(db, zoneAt, HOT_DB), t['--cell-ui-beam']],
                    [Math.min(zoneAt, HOT_DB), Math.min(db, HOT_DB), t['--cell-ui-warn']],
                    [HOT_DB, db, t['--cell-ui-hot']],
                  ];
            ctx.globalAlpha = 0.9;
            for (const [lo, hi, colour] of segments) {
              if (hi <= Math.max(lo, floor)) continue;
              const [x0, y0] = this.pt(g, c - 0.35, Math.max(lo, floor));
              const [x1, y1] = this.pt(g, c + 0.35, hi);
              ctx.fillStyle = colour;
              ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
            }
            ctx.globalAlpha = 1;
            if (st.clips > 0) {
              const [cx0, cy] = this.pt(g, c - 0.35, 0);
              const [cx1] = this.pt(g, c + 0.35, 0);
              ctx.fillStyle = t['--cell-ui-hot'];
              ctx.fillRect(Math.min(cx0, cx1), cy, Math.abs(cx1 - cx0), 4 * a.dpr);
            }
          } else {
            if (db <= floor) continue;
            const [x0, y] = this.pt(g, c - 0.35, db);
            const [x1] = this.pt(g, c + 0.35, db);
            this.beam(
              ctx,
              () => (ctx.beginPath(), ctx.moveTo(x0, y), ctx.lineTo(x1, y)),
              over ? t['--cell-ui-hot'] : t['--cell-ui-beam'],
              t['--cell-ui-beam-core'],
              2 * a.dpr,
              a.rung,
            );
          }
        }
        return;
      }
    }
  }

  /** The tap's meters, stepped once a frame however many layers read them. */
  private meter(tap: Tap, a: DrawArgs, gainDb: number): Ballistics[] {
    let m = this.meters.get(tap);
    if (!m) this.meters.set(tap, (m = { gain: gainDb, meters: Array.from({ length: tap.channels }, () => new Ballistics({ holdMs: 1500, floorDb: -90 })), stepped: -1 }));
    if (m.stepped !== this.frameNo) {
      m.stepped = this.frameNo;
      const n = Math.min(8192, Math.max(1024, Math.round((a.dt / 1000) * tap.sampleRate)));
      if (this.meterBuf.length !== n) this.meterBuf = new Float32Array(n);
      const gain = amplitudeOf(gainDb);
      for (let c = 0; c < tap.channels; c++) {
        tap.read(this.meterBuf, c);
        m.meters[c]!.step(this.meterBuf, a.dt, gain);
      }
    }
    return m.meters;
  }

  /** A tap's newest frame as bands of `perOctave`, in dB, into the layer's buffers (made again only when what they are for changes). */
  private bands(s: LayerState, source: Tap | Supply<unknown>, layer: Layer, perOctave: number, floor: number): Float64Array {
    if (isSupply(source)) return this.suppliedBands(s, source as SpectrumSupply, layer, perOctave, floor);
    const tap = source;
    const size = Number(layer.options?.size ?? 4096);
    const lowHz = Number(layer.options?.lowHz ?? 27.5);
    const highHz = Math.min(Number(layer.options?.highHz ?? 16000), tap.sampleRate / 2);
    const key = `${size} ${lowHz} ${highHz} ${perOctave}`;
    if (s.bandsKey !== key) {
      s.bandsKey = key;
      s.spectra = new Spectra(size);
      s.buf = new Float32Array(size);
      s.centres = bandCentres({ lowHz, highHz, perOctave });
      s.db = new Float64Array(s.centres.length);
    }
    tap.read(s.buf!, Number(layer.options?.channel ?? 0));
    return logBandsInto(s.spectra!.read(s.buf!, tap.sampleRate), s.centres!, perOctave, s.db!, floor);
  }

  /** A supply's spectrum on the layer's bands (#55): laid on them again only when the supply has moved; at the floor while it holds none. */
  private suppliedBands(s: LayerState, supply: SpectrumSupply, layer: Layer, perOctave: number, floor: number): Float64Array {
    const lowHz = Number(layer.options?.lowHz ?? 27.5);
    const highHz = Number(layer.options?.highHz ?? 16000);
    const key = `supply ${lowHz} ${highHz} ${perOctave} ${floor}`;
    let moved = s.bandsKey !== key;
    if (moved) {
      s.bandsKey = key;
      s.centres = bandCentres({ lowHz, highHz, perOctave });
      s.db = new Float64Array(s.centres.length);
    }
    if (s.read !== supply.count || s.readOf !== supply.latest) moved = true;
    if (!moved) return s.db!;
    s.read = supply.count;
    s.readOf = supply.latest;
    return supply.latest ? dbBandsInto(supply.latest, s.centres!, perOctave, s.db!, floor) : s.db!.fill(floor);
  }

  /**
   * A roll on rows the app placed (#56, `dsp/roll.ts`): time across or falling down, the black keys' bands shaded, a
   * scale's rows lined, bars dashed, spans ringed, each note its group's shape filled by its pitch (or its group, or
   * the beam), outlined in its player's colour off a halo of the ground, the notes before the time heard faded and
   * those after it filled faint, and a line at the time heard.
   */
  private placedRoll(ctx: Ctx, g: Geometry, layer: Layer, s: LayerState, ix: NoteIndex, rows: readonly RowPlace[], a: DrawArgs): void {
    const t = a.tokens;
    const m = layer.marks ?? {};
    const down = g.x.axis.dim !== 'time';
    const tAxis = down ? g.y : g.x;
    const view: [number, number] = [tAxis.lo, tAxis.hi];
    if (
      s.rowsOf !== rows ||
      s.layout?.direction !== (down ? 'down' : 'across') ||
      s.layout.view[0] !== view[0] ||
      s.layout.view[1] !== view[1] ||
      s.layout.edges?.size !== m.edges
    ) {
      s.rowsOf = rows;
      s.layout = rollLayout(down ? 'down' : 'across', view, rows, m.edges);
    }
    const l = s.layout!;
    const { x: bx, y: by, w: bw, h: bh } = g.box;
    const dpr = a.dpr;
    // under the notes: the black keys' bands, a scale's rows, the bars
    ctx.fillStyle = t['--cell-ui-grid'];
    ctx.globalAlpha = 0.35;
    for (const r of rows) {
      if (!r.black) continue;
      if (down) ctx.fillRect(bx + r.at * bw, by, r.size * bw, bh);
      else ctx.fillRect(bx, by + r.at * bh, bw, r.size * bh);
    }
    ctx.globalAlpha = 1;
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    ctx.lineWidth = dpr;
    if (m.marked?.length) {
      ctx.strokeStyle = t['--cell-ui-beam'];
      ctx.globalAlpha = 0.2;
      for (const row of m.marked) {
        const r = l.rows.get(row);
        if (!r) continue;
        const c = r.at + r.size / 2;
        if (down) line(bx + c * bw, by, bx + c * bw, by + bh);
        else line(bx, by + c * bh, bx + bw, by + c * bh);
      }
    }
    const dashed = (on: boolean) => ctx.setLineDash(on ? [3 * dpr, 4 * dpr] : []);
    if (m.lines?.length) {
      ctx.strokeStyle = t['--cell-ui-ink'];
      ctx.globalAlpha = 0.4;
      dashed(true);
      for (const at of m.lines) {
        const p = timeAt(l, at, bw, bh);
        if (down) line(bx, by + p, bx + bw, by + p);
        else line(bx + p, by, bx + p, by + bh);
      }
      dashed(false);
    }
    ctx.globalAlpha = 1;
    // the notes, in the groups' order bottom to top where one is given
    const order = m.order;
    const seen: number[] = [];
    eachVisible(ix, Math.min(...view), Math.max(...view), -Infinity, Infinity, (i) => seen.push(i));
    if (order?.length) {
      const rank = (gp: number | undefined) => (gp === undefined ? -1 : order.indexOf(gp));
      seen.sort((p, q) => rank(ix.notes[p]!.group) - rank(ix.notes[q]!.group) || p - q);
    }
    const colours = (s.colours ??= Array.from({ length: 128 }, (_, p) => pitchHex(p)));
    const groups = (s.groups ??= []);
    const now = m.now;
    const gap = dpr;
    for (const i of seen) {
      const n = ix.notes[i]!;
      const box = noteRect(l, n, bw, bh, gap);
      if (!box || box.w <= 0 || box.h <= 0) continue;
      const r = { x: bx + box.x, y: by + box.y, w: box.w, h: box.h };
      const shape = n.group === undefined || beyond(l, n.pitch) ? 'block' : (m.shapes?.[n.group] ?? 'block');
      const alpha = (n.group === undefined ? 1 : (m.alphas?.[n.group] ?? 1)) * (now !== undefined && n.end <= now ? (m.past ?? 0.5) : 1) * (n.ghost ? (m.ghosts ?? 0.3) : 1);
      const fillAlpha = now !== undefined && n.start > now ? (m.ahead ?? 0.4) : 0.35 + 0.65 * (n.velocity ?? 1);
      const path = () => {
        ctx.beginPath();
        if (shape === 'dot' && Math.min(r.w, r.h) >= SHAPE_MIN) {
          const c = dotIn(r, l.direction);
          ctx.moveTo(c.x + c.radius, c.y);
          ctx.arc(c.x, c.y, c.radius, 0, 2 * Math.PI);
        } else if (shape === 'pill' && Math.min(r.w, r.h) >= SHAPE_MIN) {
          const k = Math.min(r.w, r.h) / 2;
          if (down) {
            ctx.moveTo(r.x, r.y + k);
            ctx.arc(r.x + k, r.y + k, k, Math.PI, 0);
            ctx.lineTo(r.x + r.w, r.y + r.h - k);
            ctx.arc(r.x + k, r.y + r.h - k, k, 0, Math.PI);
          } else {
            ctx.moveTo(r.x + k, r.y);
            ctx.lineTo(r.x + r.w - k, r.y);
            ctx.arc(r.x + r.w - k, r.y + k, k, -Math.PI / 2, Math.PI / 2);
            ctx.lineTo(r.x + k, r.y + r.h);
            ctx.arc(r.x + k, r.y + k, k, Math.PI / 2, (3 * Math.PI) / 2);
          }
        } else {
          const pts = markPoints(shape, r, l.direction);
          ctx.moveTo(pts[0]!, pts[1]!);
          for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k]!, pts[k + 1]!);
        }
        ctx.closePath();
      };
      const outline = n.outline === undefined ? undefined : m.outlines?.[n.outline];
      if (outline) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = t['--cell-ui-face'];
        ctx.lineWidth = 3.5 * dpr;
        path();
        ctx.stroke();
      }
      ctx.fillStyle =
        m.rowColours?.get(Math.round(n.pitch)) ??
        (n.group !== undefined ? m.colours?.[n.group] : undefined) ??
        (layer.colour === 'pitch'
          ? colours[Math.max(0, Math.min(127, Math.round(n.pitch)))]!
          : layer.colour === 'group' && n.group !== undefined
            ? (groups[n.group] ??= groupHex(n.group))
            : t['--cell-ui-beam']);
      ctx.globalAlpha = alpha * fillAlpha;
      // a block is a rectangle: filled as one, no path to build (a step grid's thousand cells)
      if (outline || (shape !== 'block' && Math.min(r.w, r.h) >= SHAPE_MIN)) {
        path();
        ctx.fill();
      } else ctx.fillRect(r.x, r.y, r.w, r.h);
      if (outline) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.5 * dpr;
        path();
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // over them: the spans ringed, and the time heard
    if (m.spans?.length) {
      ctx.lineWidth = 1.5 * dpr;
      dashed(true);
      for (const sp of m.spans) {
        const p0 = timeAt(l, sp.from, bw, bh);
        const p1 = timeAt(l, sp.to, bw, bh);
        ctx.strokeStyle = sp.colour;
        ctx.beginPath();
        if (down) ctx.rect(bx + dpr, by + Math.min(p0, p1), bw - 2 * dpr, Math.abs(p1 - p0));
        else ctx.rect(bx + Math.min(p0, p1), by + dpr, Math.abs(p1 - p0), bh - 2 * dpr);
        ctx.stroke();
      }
      dashed(false);
    }
    if (now !== undefined && now >= Math.min(...view) && now <= Math.max(...view)) {
      const p = timeAt(l, now, bw, bh);
      ctx.strokeStyle = t['--cell-ui-marker'];
      ctx.lineWidth = 2 * dpr;
      if (down) line(bx, by + p, bx + bw, by + p);
      else line(bx + p, by, bx + p, by + bh);
    }
  }

  /** A paint that colours along the x axis by pitch: a gradient across a cartesian frame, round a polar one. */
  private pitchPaint(ctx: Ctx, g: Geometry, s: LayerState, fold: boolean, fallback: string): unknown {
    const projection = this.spec.frame.projection;
    const key = `${projection} ${g.box.w} ${g.box.h} ${g.x.lo} ${g.x.hi} ${fold}`;
    if (s.paint?.key === key) return s.paint.style;
    const cx = g.box.x + g.box.w / 2;
    const cy = g.box.y + g.box.h / 2;
    const gradient: unknown =
      projection === 'cartesian'
        ? ctx.createLinearGradient?.(g.box.x, 0, g.box.x + g.box.w, 0)
        : projection === 'polar'
          ? ctx.createConicGradient?.(-Math.PI / 2, cx, cy)
          : undefined;
    let style: unknown = fallback;
    if (gradient && typeof (gradient as CanvasGradient).addColorStop === 'function') {
      for (let k = 0; k <= 48; k++) {
        const f = k / 48;
        const v = valueAt(g.x, f);
        const midi = fold ? 60 + Math.min(v, 11.999) : g.x.axis.unit === 'Hz' ? midiOf(v) : v;
        (gradient as CanvasGradient).addColorStop(f, pitchHex(midi, fold ? 'stepped' : 'smooth'));
      }
      style = gradient;
    }
    s.paint = { key, style };
    return style;
  }

  /** The layer's tone table, made again only when what it is for changes. */
  private tones(s: LayerState, bands: number, lowHz: number, perOctave: number, colour: 'pitch' | 'ramp', t: Record<Token, string>): Uint8ClampedArray {
    const key = `${bands} ${lowHz} ${perOctave} ${colour} ${t['--cell-ui-face']} ${colour === 'ramp' ? [0, 1, 2, 3, 4].map((i) => t[`--cell-ui-ramp-${i}` as Token]).join() : ''}`;
    if (s.tones?.key !== key) s.tones = { key, table: toneTable(bands, lowHz, perOctave, colour, t) };
    return s.tones.table;
  }

  /** An image's pixels onto its surface: all of it, or the columns `from`…`to`. */
  private forkOptions(layer: Layer, sampleRate: number): ForkOptions {
    const o = layer.options ?? {};
    return { fx: Number(o.fx ?? 261.63), fy: Number(o.fy ?? 392), q: Number(o.q ?? 120), gain: Number(o.gain ?? 1), level: o.level === true, ember: o.ember !== false, sampleRate };
  }

  /** A figure's memory, at the box's CSS size up to MEMORY_SIDE a side, and p7's flash where the look has one. */
  private figureOf(g: Geometry, a: DrawArgs): Figure {
    const w = Math.min(MEMORY_SIDE, Math.max(1, Math.round(g.box.w / a.dpr)));
    const h = Math.min(MEMORY_SIDE, Math.max(1, Math.round(g.box.h / a.dpr)));
    return {
      memory: new Phosphor(w, h),
      ...(this.look.flash ? { flash: new Phosphor(w, h) } : {}),
      xy: new Float32Array(FIGURE_POINTS * 2),
      pts: new Float32Array(FIGURE_POINTS * 2),
      bucket: new Uint8Array(FIGURE_POINTS),
      mem: new Float32Array(FIGURE_POINTS * 2),
      head: undefined,
      memHead: undefined,
      surface: undefined,
      pixels: undefined,
    };
  }

  /**
   * A figure (decision 003): its memory faded by τ and lit along this frame's points by dwell, coloured and drawn,
   * then the fresh points drawn on it as the beam, sorted into 8 buckets by segment length so a slow stroke is
   * bright and a fast one faint; where only the ember drives the forks, the spot.
   */
  private figure(ctx: Ctx, g: Geometry, f: Figure, xy: Float32Array, count: number, layer: Layer, a: DrawArgs, quiet: boolean): void {
    const t = a.tokens;
    const tau = layer.memory?.kind === 'decay' ? layer.memory.tau : Number(t['--cell-ui-decay']) || 400;
    const m = f.memory;
    const sx = m.w / g.box.w;
    const sy = m.h / g.box.h;
    for (let i = 0; i < count; i++) {
      const [x, y] = this.pt(g, xy[i * 2]!, xy[i * 2 + 1]!);
      f.pts[i * 2] = x;
      f.pts[i * 2 + 1] = y;
      f.mem[i * 2] = (x - g.box.x) * sx;
      f.mem[i * 2 + 1] = (y - g.box.y) * sy;
    }
    // The memory: a segment's light is its time, so the frame's light is spread over its points.
    m.fade(a.dt, tau);
    f.flash?.fade(a.dt, this.look.flash!);
    if (count) {
      // The beam's light is its time: DWELL_LIGHT a second, shared by the frame's segments; the ember's fainter.
      const energy = ((quiet ? 0.25 : 1) * DWELL_LIGHT * a.dt) / 1000 / count;
      m.trace(f.mem, count, energy, f.memHead);
      f.flash?.trace(f.mem, count, energy * 1.5, f.memHead);
    }
    const key = `${t['--cell-ui-afterglow']} ${t['--cell-ui-beam']} ${t['--cell-ui-beam-core']} ${this.look.blend}`;
    if (f.tables?.key !== key) {
      const dark = this.look.blend === 'multiply' ? [255, 255, 255] : [0, 0, 0];
      const glow = phosphorTable(dark, rgbOfCss(t['--cell-ui-afterglow']), rgbOfCss(t['--cell-ui-beam']));
      f.tables = { key, glow, ...(f.flash ? { flash: phosphorTable([0, 0, 0], rgbOfCss(t['--cell-ui-beam']), rgbOfCss(t['--cell-ui-beam-core'])) } : {}) };
    }
    if (!f.surface && typeof ImageData !== 'undefined') {
      f.surface = surfaceOf(m.w, m.h);
      if (f.surface) f.pixels = new ImageData(m.w, m.h);
    }
    if (f.surface && f.pixels) {
      const [top, bottom] = m.colour(
        f.pixels.data,
        f.tables.glow,
        f.flash && f.tables.flash ? { memory: f.flash, table: f.tables.flash } : undefined,
        this.look.blend === 'multiply',
      );
      if (bottom >= top) f.surface.ctx.putImageData(f.pixels, 0, 0, 0, top, m.w, bottom - top + 1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(f.surface.canvas, 0, 0, m.w, m.h, g.box.x, g.box.y, g.box.w, g.box.h);
    }
    // The fresh trace, by dwell: a segment's length in CSS px sorts it into a bucket, log2, so 1 px and 128 px are 8 apart.
    if (count) {
      const head = f.head;
      const w = 1.2 * a.dpr;
      const first = head ? 0 : 1;
      const used = new Uint16Array(DWELL_BUCKETS);
      let px = head ? head[0] : f.pts[0]!;
      let py = head ? head[1] : f.pts[1]!;
      for (let i = first; i < count; i++) {
        const x = f.pts[i * 2]!;
        const y = f.pts[i * 2 + 1]!;
        const k = Math.min(DWELL_BUCKETS - 1, Math.floor(Math.log2(1 + Math.hypot(x - px, y - py) / a.dpr)));
        f.bucket[i] = k;
        used[k]!++;
        px = x;
        py = y;
      }
      for (let b = 0; b < DWELL_BUCKETS; b++) {
        if (!used[b]) continue;
        const path = () => {
          ctx.beginPath();
          for (let i = first; i < count; i++) {
            if (f.bucket[i] !== b) continue;
            const prev = i === 0 ? head! : [f.pts[(i - 1) * 2]!, f.pts[(i - 1) * 2 + 1]!];
            ctx.moveTo(prev[0]!, prev[1]!);
            ctx.lineTo(f.pts[i * 2]!, f.pts[i * 2 + 1]!);
          }
        };
        const alpha = (quiet ? 0.45 : 1) * (1 - b / DWELL_BUCKETS) ** 1.5;
        this.beam(ctx, path, t['--cell-ui-beam'], t['--cell-ui-beam-core'], w, a.rung, Math.max(0.04, alpha));
      }
      f.head = [f.pts[(count - 1) * 2]!, f.pts[(count - 1) * 2 + 1]!];
      f.memHead = [f.mem[(count - 1) * 2]!, f.mem[(count - 1) * 2 + 1]!];
    }
    if (quiet && f.head) {
      // The spot, where the beam is this instant: Quintenzirkel's spark, a hot core in a soft ring.
      const [x, y] = f.head;
      ctx.fillStyle = t['--cell-ui-beam'];
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.moveTo(x + 4 * a.dpr, y);
      for (let k = 1; k <= 12; k++) ctx.lineTo(x + 4 * a.dpr * Math.cos((k * Math.PI) / 6), y + 4 * a.dpr * Math.sin((k * Math.PI) / 6));
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = t['--cell-ui-beam-core'];
      ctx.fillRect(x - a.dpr, y - a.dpr, 2 * a.dpr, 2 * a.dpr);
    }
  }

  /** The forks of a `forks` layer, for a readout: their state, or none before the first frame. */
  forksOf(layer: number): Forks | undefined {
    return this.states[layer]?.forks;
  }

  private upload(img: Img, from = 0, to = img.w): void {
    if (!img.surface) {
      img.surface = surfaceOf(img.w, img.h);
      if (!img.surface || typeof ImageData === 'undefined') return;
      img.pixels = new ImageData(img.data, img.w, img.h);
      from = 0;
      to = img.w;
    }
    if (img.pixels) img.surface.ctx.putImageData(img.pixels, 0, 0, from, 0, to - from, img.h);
  }

  /** A layer's image, for a test: its pixels and size, or none. */
  imageOf(layer: number): { data: Uint8ClampedArray; w: number; h: number } | undefined {
    const img = this.states[layer]?.image;
    return img && { data: img.data, w: img.w, h: img.h };
  }

  /** Forget held peaks and clips: a meter's click. */
  resetHolds(): void {
    for (const m of this.meters.values()) for (const b of m.meters) b.reset();
  }

  private polyline(ctx: Ctx, g: Geometry, ys: Float32Array, n: number, x0: number, dx: number, rung: number): void {
    ctx.beginPath();
    const px = g.box.w / (rung >= 2 ? 2 : 1);
    if (n <= px * 2) {
      for (let i = 0; i < n; i++) {
        const [x, y] = this.pt(g, x0 + i * dx, ys[i]!);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      return;
    }
    // More samples than pixels: each column's min and max, so a peak between pixels is never dropped.
    const per = n / px;
    for (let c = 0; c < px; c++) {
      let lo = Infinity;
      let hi = -Infinity;
      const end = Math.min(n, Math.floor((c + 1) * per));
      for (let i = Math.floor(c * per); i < end; i++) ((lo = Math.min(lo, ys[i]!)), (hi = Math.max(hi, ys[i]!)));
      const tx = x0 + (c + 0.5) * per * dx;
      const [x, y0] = this.pt(g, tx, lo);
      const [, y1] = this.pt(g, tx, hi);
      if (c) ctx.lineTo(x, y0);
      else ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
  }

  private needle(ctx: Ctx, g: Geometry, along: 'x' | 'y', v: number, colour: string, dpr: number, unit?: 'dBFS'): void {
    // Across the other axis in 16 steps, so the needle bends with a polar or spiral frame.
    const f = along === 'x' ? fraction(g.x, v) : fraction(g.y, v, unit);
    ctx.beginPath();
    for (let k = 0; k <= 16; k++) {
      const fo = k / 16;
      const [x, y] = along === 'x' ? project(this.spec.frame.projection, g.box, f, fo) : project(this.spec.frame.projection, g.box, fo, f);
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5 * dpr;
    ctx.globalAlpha = 1;
    ctx.stroke();
  }
}

/** A channel's pyramid: its kept peaks when their count fits it, else made in one pass. */
export function pyramidOf(samples: Float32Array, kept: TakePeaks | undefined): PeakPyramid {
  const n = kept && kept.block > 0 ? Math.ceil(samples.length / kept.block) : -1;
  return kept && kept.min.length === n && kept.max.length === n ? { samples, block: kept.block, min: kept.min, max: kept.max } : peakPyramid(samples);
}
