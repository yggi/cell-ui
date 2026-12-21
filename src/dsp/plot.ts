// Decision 002's Plot as plain data: a frame and its layers, the readings declared by what they yield, the check
// that refuses a layer the frame cannot draw (with a message, never a blank), and the presets as specs.

import { UNITS, type Axis, type Dim, type Projection, type Unit } from './axis';
import type { MarkShape, RollDirection } from './roll';

export interface Frame {
  x: Axis;
  y: Axis;
  projection: Projection;
}

export type Mark = 'line' | 'band' | 'area' | 'bars' | 'dots' | 'image' | 'needle' | 'rects';

export type Memory =
  { kind: 'hold'; ms: number; fall?: number } | { kind: 'decay'; tau: number } | { kind: 'trail'; count: number } | { kind: 'scroll'; ms: number } | { kind: 'accumulate' };

export interface Layer {
  /** A source's name, resolved from those the app hands `<Plot>` beside the spec. */
  source: string;
  /** A registered reading, by name. */
  reading: string;
  options?: Record<string, number | string | boolean>;
  mark: Mark;
  memory?: Memory;
  /** A third quantity, as brightness or colour. */
  z?: Axis;
  /** How the layer is coloured (decision 003): by pitch where it yields frequency, else the look's beam; a roll's notes by their group (decision 008). */
  colour?: 'pitch' | 'ramp' | 'beam' | 'group';
  /** A roll's marks on its placed rows (#56, `events` with a `rows` source). */
  marks?: RollMarks;
}

/** How a roll on placed rows draws its notes and what lies under them (#56): plain data, an app's colours resolved. */
export interface RollMarks {
  /** Each group's shape, by its number; a block where none is given. */
  shapes?: readonly MarkShape[];
  /** Each group's opacity, by its number (a voice that doesn't sound here, the band behind the lead); 1 where none is given. */
  alphas?: readonly number[];
  /** The colours a note's `outline` names, by number, kept off its fill by a halo of the ground. */
  outlines?: readonly string[];
  /** The groups drawn bottom to top; in the notes' own order where none is given. */
  order?: readonly number[];
  /** The time heard, s: a line across, the notes ended before it at `past` opacity and those not yet begun filled at `ahead`. */
  now?: number;
  past?: number;
  ahead?: number;
  /** Spans of time ringed, dashed, each in its colour: a bar a motif came from. */
  spans?: readonly { readonly from: number; readonly to: number; readonly colour: string }[];
  /** Times a dashed line marks across the rows: each bar's start. */
  lines?: readonly number[];
  /** Rows a faint line marks along their middle: a scale's notes. */
  marked?: readonly number[];
  /** A note beyond the pitch rows drawn as a thin block at the edge it lies beyond, in a band this wide (a fraction of the side, `EDGE` as Jambot's): which way to move the octave. */
  edges?: number;
  /** How faint a `ghost` note is drawn (0.3 by default). */
  ghosts?: number;
  /** Each group's fill, by its number, over the layer's colouring (an app's own and a band's: teal and amber). */
  colours?: readonly string[];
  /** Each row's fill, by its row, over the groups' and the layer's (a scale's rows in the app's own palette). */
  rowColours?: ReadonlyMap<number, string>;
}

export interface PlotSpec {
  frame: Frame;
  layers: Layer[];
  /** A named look (decision 003). */
  look: string;
}

export type Shape = 'curve' | 'figure' | 'column' | 'grid';

/** What a reading yields: its shape, the dimensions it places things on (with their units), the marks it suits. */
export interface ReadingKind {
  shape: Shape;
  /** Dimensions the reading's output lies along, each in a unit; one of them may be `one`: a single value drawn across. */
  yields: { dim: Dim; unit: Unit }[];
  /** Yields a third quantity, for a `z` axis or a mark's brightness. */
  z?: { dim: Dim; unit: Unit };
  /** Binned (chroma, bars): may sit on a wrap with a step other than 1. */
  binned?: boolean;
  marks: Mark[];
  /** Which source a reading takes: `spectrum` and `spectra` take an app's own readings too (a supply, #55). */
  takes: 'tap' | 'take' | 'value' | 'events' | 'supply';
}

/**
 * Every reading decision 002's presets table names, declared by what it yields. A consumer registers its own
 * under its own name (`READINGS[name] = …`); which ones `<Plot>` draws yet is the renderer's (src/web/render.ts).
 */
export const READINGS: Record<string, ReadingKind> = {
  wave: {
    shape: 'curve',
    yields: [
      { dim: 'time', unit: 's' },
      { dim: 'level', unit: 'FS' },
    ],
    marks: ['line', 'dots', 'area'],
    takes: 'tap',
  },
  peaks: {
    shape: 'column',
    yields: [
      { dim: 'time', unit: 's' },
      { dim: 'level', unit: 'FS' },
    ],
    marks: ['band', 'line'],
    takes: 'take',
  },
  playhead: { shape: 'curve', yields: [{ dim: 'time', unit: 's' }], marks: ['needle'], takes: 'value' },
  level: {
    shape: 'curve',
    yields: [
      { dim: 'index', unit: 'channel' },
      { dim: 'level', unit: 'dBFS' },
    ],
    binned: true,
    marks: ['bars', 'dots', 'needle'],
    takes: 'tap',
  },
  threshold: { shape: 'curve', yields: [{ dim: 'level', unit: 'dBFS' }], marks: ['needle'], takes: 'value' },
  spectrum: {
    shape: 'curve',
    yields: [
      { dim: 'frequency', unit: 'Hz' },
      { dim: 'level', unit: 'dBFS' },
    ],
    marks: ['line', 'area', 'dots', 'bars'],
    takes: 'tap',
  },
  spectra: {
    shape: 'column',
    yields: [
      { dim: 'frequency', unit: 'Hz' },
      { dim: 'time', unit: 's' },
    ],
    z: { dim: 'level', unit: 'dBFS' },
    marks: ['image'],
    takes: 'tap',
  },
  spectrogram: {
    shape: 'grid',
    yields: [
      { dim: 'time', unit: 's' },
      { dim: 'frequency', unit: 'Hz' },
    ],
    z: { dim: 'level', unit: 'dBFS' },
    marks: ['image'],
    takes: 'take',
  },
  cwt: {
    shape: 'grid',
    yields: [
      { dim: 'time', unit: 's' },
      { dim: 'frequency', unit: 'Hz' },
    ],
    z: { dim: 'level', unit: 'dBFS' },
    marks: ['image'],
    takes: 'take',
  },
  pitch: { shape: 'curve', yields: [{ dim: 'frequency', unit: 'Hz' }], marks: ['needle'], takes: 'tap' },
  cents: { shape: 'curve', yields: [{ dim: 'interval', unit: 'cents' }], marks: ['needle'], takes: 'value' },
  chroma: {
    shape: 'curve',
    yields: [
      { dim: 'frequency', unit: 'midi' },
      { dim: 'level', unit: 'dB' },
    ],
    binned: true,
    marks: ['bars', 'dots'],
    takes: 'tap',
  },
  xy: {
    shape: 'figure',
    yields: [
      { dim: 'level', unit: 'FS' },
      { dim: 'level', unit: 'FS' },
    ],
    marks: ['line', 'dots'],
    takes: 'tap',
  },
  forks: {
    shape: 'figure',
    yields: [
      { dim: 'level', unit: 'FS' },
      { dim: 'level', unit: 'FS' },
    ],
    marks: ['line', 'dots'],
    takes: 'tap',
  },
  /** A value over time an app has read (#55): a cell's value, a parameter's glide; `steps` draws it held between points. */
  trace: {
    shape: 'curve',
    yields: [
      { dim: 'time', unit: 's' },
      { dim: 'level', unit: 'FS' },
    ],
    marks: ['line'],
    takes: 'supply',
  },
  events: {
    shape: 'grid',
    yields: [
      { dim: 'time', unit: 's' },
      { dim: 'frequency', unit: 'midi' },
    ],
    z: { dim: 'level', unit: 'FS' },
    marks: ['rects', 'dots'],
    takes: 'events',
  },
};

/** Why a layer cannot be drawn on its frame, or undefined when it can. */
export function refusal(frame: Frame, layer: Layer, readings: Record<string, ReadingKind> = READINGS): string | undefined {
  const kind = readings[layer.reading];
  if (!kind) return `no reading is called ${layer.reading}`;
  if (!kind.marks.includes(layer.mark)) return `${layer.reading} is not drawn as ${layer.mark}; it is drawn as ${kind.marks.join(', ')}`;
  const axes = [frame.x, frame.y, ...(layer.z ? [layer.z] : [])];
  for (const a of [frame.x, frame.y, layer.z]) if (a && !(UNITS[a.dim] as readonly string[]).includes(a.unit)) return `${a.unit} is not a unit of ${a.dim}`;
  // Each yielded dimension needs an axis of it; two of one dimension (xy) need two.
  const left = [...axes];
  for (const y of kind.yields) {
    const i = left.findIndex((a) => a.dim === y.dim);
    if (i < 0) return `${layer.reading} yields ${y.dim}, which this frame has no axis for${kind.z ? '' : ' (nor a z)'}`;
    if (y.dim === 'index' && left[i]!.unit !== y.unit) return `${layer.reading} yields ${y.unit}, not ${left[i]!.unit}`;
    left.splice(i, 1);
  }
  for (const a of [frame.x, frame.y])
    if (a.wrap && (a.wrap.step ?? 1) !== 1 && !kind.binned && kind.yields.some((y) => y.dim === a.dim))
      return `a wrap with step ${a.wrap.step} tears ${layer.reading}, which is continuous: use a binned reading (chroma)`;
  return undefined;
}

/** Every layer's refusal, by index; empty when the whole spec draws. */
export function check(spec: PlotSpec, readings: Record<string, ReadingKind> = READINGS): { layer: number; why: string }[] {
  return spec.layers.flatMap((layer, i) => {
    const why = refusal(spec.frame, layer, readings);
    return why ? [{ layer: i, why }] : [];
  });
}

const time = (range?: [number, number]): Axis => ({ dim: 'time', unit: 's', ...(range ? { range } : { range: 'auto' }) });
const fs: Axis = { dim: 'level', unit: 'FS', range: [-1, 1] };
const dbfs = (floor = -60): Axis => ({ dim: 'level', unit: 'dBFS', range: [floor, 0] });
const hz: Axis = { dim: 'frequency', unit: 'Hz', log: true, range: [27.5, 16000], ticks: 'octaves' };
const cart = (x: Axis, y: Axis): Frame => ({ x, y, projection: 'cartesian' });

export interface ScopeOptions {
  /** How long the screen is, ms: 10 by default. */
  ms?: number;
  /** Whether the sweep starts on a rising edge: true by default. */
  triggered?: boolean;
  /** The afterglow's τ, ms; 0 for none: 120 by default. */
  tau?: number;
  channel?: number;
  look?: string;
}

export const scopeSpec = ({ ms = 10, triggered = true, tau = 120, channel = 0, look = 'amber' }: ScopeOptions = {}): PlotSpec => ({
  frame: cart(time([0, ms / 1000]), fs),
  layers: [{ source: 'tap', reading: 'wave', options: { triggered, channel }, mark: 'line', ...(tau > 0 ? { memory: { kind: 'decay', tau } } : {}) }],
  look,
});

export interface WaveformOptions {
  /** The view, in seconds of the take. */
  view: [number, number];
  /** Draw the playhead on the canvas: true by default; `Waveform` lays it over as an element instead, so the take is not redrawn as it moves. */
  playhead?: boolean;
  look?: string;
}

export const waveformSpec = ({ view, playhead = true, look = 'flat' }: WaveformOptions): PlotSpec => ({
  frame: cart(time(view), fs),
  layers: [{ source: 'take', reading: 'peaks', mark: 'band' }, ...(playhead ? [{ source: 'playhead', reading: 'playhead', mark: 'needle' } as const] : [])],
  look,
});

export interface LevelMeterOptions {
  channels?: number;
  /** The meter's floor, dBFS: −60 by default. */
  floor?: number;
  /** How long a peak is held, ms: 1500 by default. */
  holdMs?: number;
  look?: string;
}

export const levelMeterSpec = ({ channels = 1, floor = -60, holdMs = 1500, look = 'flat' }: LevelMeterOptions = {}): PlotSpec => ({
  frame: cart({ dim: 'index', unit: 'channel', range: [-0.5, channels - 0.5] }, dbfs(floor)),
  layers: [
    { source: 'tap', reading: 'level', mark: 'bars', options: { zones: 'trigger' } },
    { source: 'tap', reading: 'level', options: { of: 'peak' }, mark: 'dots', memory: { kind: 'hold', ms: holdMs, fall: 20 } },
    { source: 'trigger', reading: 'threshold', mark: 'needle' },
  ],
  look,
});

export interface SpectrumOptions {
  /** `polar` draws the spectrum as a wheel: frequency round, level out. */
  coords?: 'cartesian' | 'polar';
  mark?: 'area' | 'line';
  /** Every octave folded onto one, each pitch class the loudest of its octaves (Cell studio's tonal spectrum). */
  fold12?: boolean;
  /** A peak hold that falls at 1.1 of the range a second (quintenzirkel's `spectrum.js`): true by default. */
  hold?: boolean;
  /** A needle at the pitch found: false by default. */
  pitch?: boolean;
  /** The transform's size, samples: 4096 by default. */
  size?: number;
  lowHz?: number;
  highHz?: number;
  floor?: number;
  look?: string;
}

/** The C an octave below the piano's lowest, where a folded spectrum's bands start so each lies on a pitch class. */
const C1 = 32.70319566257483;

export const spectrumSpec = ({
  coords = 'cartesian',
  mark = 'area',
  fold12 = false,
  hold = true,
  pitch = false,
  size = 4096,
  lowHz = 27.5,
  highHz = 16000,
  floor = -90,
  look = 'amber',
}: SpectrumOptions = {}): PlotSpec => ({
  frame: {
    x: fold12 ? { dim: 'frequency', unit: 'midi', range: [0, 12], ticks: 'notes' } : { ...hz, range: [lowHz, highHz] },
    y: dbfs(floor),
    projection: coords,
  },
  layers: [
    {
      source: 'tap',
      reading: 'spectrum',
      options: { size, fold12, ...(fold12 ? { lowHz: C1, highHz: C1 * 2 ** 8 } : { lowHz, highHz }) },
      mark,
      ...(hold ? { memory: { kind: 'hold', ms: 500, fall: 1.1 * -floor } as const } : {}),
      colour: 'pitch',
    },
    ...(pitch && !fold12 ? [{ source: 'tap', reading: 'pitch', mark: 'needle' } as const] : []),
  ],
  look,
});

export interface WaterfallOptions {
  /** How much history the image holds, s: 8 by default. */
  seconds?: number;
  /** A row every this many ms: 40 by default. */
  rowMs?: number;
  size?: number;
  lowHz?: number;
  highHz?: number;
  floor?: number;
  colour?: 'pitch' | 'ramp';
  look?: string;
}

export const waterfallSpec = ({
  seconds = 8,
  rowMs = 40,
  size = 4096,
  lowHz = 27.5,
  highHz = 16000,
  floor = -90,
  colour = 'pitch',
  look = 'flat',
}: WaterfallOptions = {}): PlotSpec => ({
  frame: cart({ ...hz, range: [lowHz, highHz] }, time([-seconds, 0])),
  layers: [{ source: 'tap', reading: 'spectra', options: { size, rowMs, lowHz, highHz }, mark: 'image', memory: { kind: 'scroll', ms: seconds * 1000 }, z: dbfs(floor), colour }],
  look,
});

export interface SpectrographOptions {
  /** The view, in seconds of the take. */
  view: [number, number];
  lowHz?: number;
  highHz?: number;
  floor?: number;
  colour?: 'pitch' | 'ramp';
  look?: string;
  /** Fourier's spectrogram (`spectrogram`), or the wavelets' scalogram (`cwt`, yggi/cell-ui#9). */
  reading?: 'spectrogram' | 'cwt';
}

/** A take's spectrogram or scalogram: the whole take's (`grid`), and over it a finer one of the span in view (`detail`) once computed. */
export const spectrographSpec = ({ view, lowHz = 20, highHz = 20000, floor = -90, colour = 'pitch', look = 'flat', reading = 'spectrogram' }: SpectrographOptions): PlotSpec => ({
  frame: cart(time(view), { ...hz, range: [lowHz, highHz] }),
  layers: (['grid', 'detail'] as const).map((source) => ({ source, reading, mark: 'image', z: dbfs(floor), colour })),
  look,
});

export interface LissajousOptions {
  /** The afterglow's τ, ms: 700 by default. */
  tau?: number;
  /** The figure's size, a multiplier on full scale. */
  gain?: number;
  look?: string;
}

/** Left across, right up: a stereo tap's figure, kept in a phosphor (decision 003). */
export const lissajousSpec = ({ tau = 700, gain = 1, look = 'amber' }: LissajousOptions = {}): PlotSpec => ({
  frame: cart(fs, fs),
  layers: [{ source: 'tap', reading: 'xy', options: { gain }, mark: 'line', memory: { kind: 'decay', tau } }],
  look,
});

export interface HarmonographOptions {
  /** The fork across and the fork up, Hz. */
  fx: number;
  fy: number;
  /** How sharply the forks are tuned (`qOf`): 121 by default, Quintenzirkel's "tuned". */
  q?: number;
  /** The figure's size, a multiplier: 1 frames the reference swing. */
  gain?: number;
  /** Level the figure with a soft knee. */
  level?: boolean;
  /** The ember: the forks hear a floor of noise, so in silence the spot wanders at their bandwidth. */
  ember?: boolean;
  /** The afterglow's τ, ms: 700 by default. */
  tau?: number;
  channel?: number;
  look?: string;
}

/** Two forks driven by a tap, one across and one up (yggi/cell-ui#8): the harmonograph, kept in a phosphor. */
export const harmonographSpec = ({ fx, fy, q = 121, gain = 1, level = false, ember = true, tau = 700, channel = 0, look = 'amber' }: HarmonographOptions): PlotSpec => ({
  frame: cart(fs, fs),
  layers: [{ source: 'tap', reading: 'forks', options: { fx, fy, q, gain, level, ember, channel }, mark: 'line', memory: { kind: 'decay', tau } }],
  look,
});

/** Decision 002's presets table, row by row, as specs: each one `check` accepts (`plot.test.ts`). */
export interface RollOptions {
  /** The time shown, s. */
  view: [number, number];
  /** The lowest and highest note shown, MIDI: a row each. */
  pitches?: [number, number];
  playhead?: boolean;
  /** By pitch (the hub's colour), the look's beam, or by each note's group (`groupHex`, decision 008; a note of none in the beam). */
  colour?: 'pitch' | 'beam' | 'group';
  /** The black keys' rows shaded. */
  rows?: boolean;
  /** `rects` a note's length; `dots` its onset. */
  mark?: 'rects' | 'dots';
  look?: string;
  projection?: 'cartesian' | 'polar' | 'spiral';
  /**
   * Rows placed by the app (#56): the notes on a `rows` source of `RowPlace`s (`dsp/roll.ts`), not a semitone a row,
   * time running `across` or falling `down` onto them, drawn by `marks`; `ticks: 'none'` leaves the time side unlabelled
   * (a step grid's, counted in steps).
   */
  placed?: { direction: RollDirection; marks?: RollMarks; ticks?: 'none' };
}

/**
 * A piano roll (yggi/cell-ui#11): events over time and pitch, a row a semitone, velocity on z as brightness; a pure
 * viewer, its edits the app's layers over it (decisions 002 and 005). A midi axis is a log Hz axis, so a roll lies on
 * the same pitch axis as a spectrograph's.
 */
export const rollSpec = ({
  view,
  pitches = [21, 108],
  playhead = true,
  colour = 'pitch',
  rows = true,
  mark = 'rects',
  look = 'flat',
  projection = 'cartesian',
  placed,
}: RollOptions): PlotSpec => {
  const notes: Layer = { source: 'notes', reading: 'events', mark, z: { dim: 'level', unit: 'FS', range: [0, 1] }, colour, options: { rows } };
  if (!placed) {
    return {
      frame: { x: time(view), y: { dim: 'frequency', unit: 'midi', range: [pitches[0] - 0.5, pitches[1] + 0.5], ticks: 'notes' }, projection },
      layers: [notes, ...(playhead ? [{ source: 'playhead', reading: 'playhead', mark: 'needle' } as const] : [])],
      look,
    };
  }
  // the rows' side is the app's places, its ticks the keys beside it; the time side runs either way
  const side: Axis = { dim: 'frequency', unit: 'midi', range: [0, 1], ticks: 'none' };
  // the time side, in seconds, or in steps with no ticks (a step grid)
  const along: Axis = placed.ticks === 'none' ? { ...time(view), ticks: 'none' } : time(view);
  const layer: Layer = { ...notes, options: { rows: 'placed' }, ...(placed.marks ? { marks: placed.marks } : {}) };
  return {
    frame: placed.direction === 'across' ? { x: along, y: side, projection: 'cartesian' } : { x: side, y: along, projection: 'cartesian' },
    layers: [layer],
    look,
  };
};

/**
 * A tuner (yggi/cell-ui#12): how far a held pitch is from its note, a needle on a cents axis, the band counted in
 * tune shaded about 0. The pitch is read off the page in the analysis worker and held there by the widget (`Tuner`),
 * so the reading here is a value: the cents, or nothing when no pitch is held.
 */
export const tunerSpec = ({ band = 3, look = 'flat' }: { band?: number; look?: string } = {}): PlotSpec => ({
  frame: cart({ dim: 'interval', unit: 'cents', range: [-50, 50] }, { dim: 'index', unit: 'channel', range: [-0.5, 0.5] }),
  layers: [{ source: 'cents', reading: 'cents', mark: 'needle', options: { band } }],
  look,
});

export const PRESETS: Record<string, PlotSpec> = {
  Scope: scopeSpec(),
  Waveform: waveformSpec({ view: [0, 10] }),
  LevelMeter: levelMeterSpec({ channels: 2 }),
  Spectrum: spectrumSpec({ pitch: true }),
  'Spectrum wheel': spectrumSpec({ coords: 'polar', mark: 'line' }),
  'Tonal spectrum': spectrumSpec({ fold12: true }),
  Waterfall: waterfallSpec(),
  Spectrograph: spectrographSpec({ view: [0, 10] }),
  Scalogram: spectrographSpec({ view: [0, 10], reading: 'cwt' }),
  Lissajous: lissajousSpec(),
  Harmonograph: harmonographSpec({ fx: 261.63, fy: 392 }),
  Tuner: tunerSpec(),
  Wheel: {
    frame: { x: { ...hz, wrap: { period: 12 } }, y: time(), projection: 'polar' },
    layers: [{ source: 'tap', reading: 'spectra', mark: 'image', memory: { kind: 'scroll', ms: 8000 }, z: dbfs(-90), colour: 'pitch' }],
    look: 'flat',
  },
  Helix: {
    frame: { x: { dim: 'frequency', unit: 'midi', range: [21, 108], wrap: { period: 12 } }, y: { dim: 'level', unit: 'dB', range: [-70, 0] }, projection: 'spiral' },
    layers: [{ source: 'tap', reading: 'spectrum', mark: 'line', memory: { kind: 'decay', tau: 400 }, colour: 'pitch' }],
    look: 'amber',
  },
  Fifths: {
    frame: { x: { dim: 'frequency', unit: 'midi', range: [0, 12], wrap: { period: 12, step: 7 } }, y: { dim: 'level', unit: 'dB', range: [-40, 0] }, projection: 'polar' },
    layers: [{ source: 'tap', reading: 'chroma', mark: 'bars', memory: { kind: 'hold', ms: 800, fall: 12 }, colour: 'pitch' }],
    look: 'amber',
  },
  'Piano roll': rollSpec({ view: [0, 10] }),
};
