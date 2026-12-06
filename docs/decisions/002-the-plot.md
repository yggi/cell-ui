# 002 · The Plot: one frame, layers of readings, the widgets its presets

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "think about the general shape of the audio instruments, they all basically map 2 axis with different options/readings. try to keep it as general as reasonably possible. ideally, it should enable a whole continuum of Widgets from a 'meta-widget'"; on its first draft: layers on one frame, the spec plain data, axes by unit, "Cartesian, polar, spiral. general projection layer", memory as "history and its presentation", the roll "as a pure viewer, not editable", canvas 2D, the forks on the main thread with performance checks).

## Context

The family's audio views (surveyed for decision 001) differ less than their code does.
A scope, a spectrum and a level meter each draw one quantity against another at one instant; a waterfall stacks a spectrum over time; a harmonograph traces two signals against each other; Cell studio's spectrum wheel is a waterfall bent round a circle; a piano roll is notes over time and pitch.
And most real views are several of these at once: Jambot's spectrum is an area with a line at the heard pitch, Quintenzirkel's scope a faint trace a voice under the beam of their sum, a recorder's meter bars with a peak hold and a trigger line.
Written one by one, each repeats the axes, the scaling, the frame loop and the theme, and a view in between is a new widget each time.

## Decision

### A view is a frame and layers

```ts
interface PlotSpec {
  frame: Frame; // the axes and how they are projected, shared by every layer
  layers: Layer[]; // drawn in order, each one reading of one source
  look: string; // a named look (decision 003)
}

interface Layer {
  source: string; // a name, resolved from the sources the app hands <Plot> beside the spec
  reading: string; // a registered reading, by name, with its options below
  options?: Record<string, number | string | boolean>;
  mark: 'line' | 'band' | 'area' | 'bars' | 'dots' | 'image' | 'needle' | 'rects';
  memory?: Memory; // its history (below)
  z?: Axis; // a third quantity, as brightness or colour
}
```

**A spec is plain data**: JSON in and out, nothing live in it.
Sources are named in the spec and handed to `<Plot sources={{ mic: tap, take, notes }}>` beside it, so a spec can be saved (cell-universe could keep a sample's view in its page), checked before anything draws, and sent to a worker with its renderer (decision 004).
The named widgets are presets: a function from a widget's props to a spec, and a thin component around `<Plot>`; a prop given overrides the preset.

### Axes by dimension and unit

An axis says what it measures, in which unit, and how it is laid out:

```ts
interface Axis {
  dim: 'time' | 'frequency' | 'level' | 'interval' | 'index';
  unit: Unit; // within its dimension; conversions are built in and exact
  log?: boolean;
  wrap?: { period: number; step?: number }; // a circular axis: pitch class, a bar
  range?: [number, number] | 'auto' | 'follow';
  ticks?: 'auto' | 'octaves' | 'notes' | 'decades' | 'bars';
}
```

| Dimension   | Units                                                                        |
| ----------- | ---------------------------------------------------------------------------- |
| `time`      | `s`, `ms`, `samples` (the source's rate), `beats` (a tempo the source gives) |
| `frequency` | `Hz`, `midi` (69 is A4, its reference settable), `oct`                       |
| `level`     | `FS` (a sample's value, ±1), `dBFS`, `dB` (relative to the loudest seen)     |
| `interval`  | `cents`, `semitones`, `ratio`                                                |
| `index`     | `channel`, `bin`, `voice`                                                    |

A reading declares what it yields by dimension and unit; a layer binds to the frame by dimension, and the projection converts.
So the units do the work names would otherwise do:

- **A log axis in Hz is a linear axis in midi**: the projection treats them as one line, so a spectrograph in Hz and a roll of notes in midi lie on the same pitch axis with no code between them.
- **A tonal spectrum is a wrap**: `{ dim: 'frequency', unit: 'midi', wrap: { period: 12 } }` (Cell studio's `fold=12`).
- **A circle of fifths is a wrap with a step**: `wrap: { period: 12, step: 7 }` places pitch class `p` at `7p mod 12` (step 5 for fourths); a step other than 1 is accepted only for a binned reading (chroma), since it tears a continuous axis.
- **A time axis in samples, seconds and beats** is one axis: a take's waveform and its notes line up on it.
- **dB relative to the loudest** is a unit, not a special case in each image (cells' and Cell studio's 70 dB below the loudest).

A layer whose dimensions the frame lacks is refused with a message in the view, never a blank or a guess.

### A general projection

The frame's projection maps (x, y) in axis units to the screen, and is one of three:

| Projection  | x becomes                                       | y becomes                              |
| ----------- | ----------------------------------------------- | -------------------------------------- |
| `cartesian` | across                                          | up                                     |
| `polar`     | the angle (a wrapped x is a full turn a period) | the radius                             |
| `spiral`    | the angle, by x's wrap (an octave a turn)       | the radius grows a step a turn, plus y |

The spiral is the pitch helix seen from above (cells' `helix.ts`): frequency as the angle by pitch class and the radius by octave, so octaves line up on a ray; with `step: 7` the rays are a circle of fifths (Quintenzirkel's).
Every projection is a pure function in `dsp/` with its inverse, so a pointer maps back to axis units in any of them.

### Readings, and their shapes

**A reading is pure** (`@yggi/cell-ui/dsp`), registered by name, keeps its state in an object it is handed, declares its outputs by dimension and unit, and yields one of four shapes:

| Shape  | Is                                                                                 | Readings                                          |
| ------ | ---------------------------------------------------------------------------------- | ------------------------------------------------- |
| Curve  | y over x, at one instant                                                           | wave (triggered), level, spectrum, chroma, pitch  |
| Figure | ordered (x, y) points                                                              | xy (left against right), forks (the harmonograph) |
| Column | values over one axis at one instant; `memory: scroll` stacks columns into an image | spectrum over time, cwt over time                 |
| Grid   | a whole image, or rectangles                                                       | spectrograph and scalogram of a take, events      |

A reading a consumer needs and cell-ui lacks is registered by the consumer under its own name; it lands here when a second consumer needs it.

### Memory: history, and the look its presentation

**Memory says what a layer remembers and for how long**; the look (decision 003) says how the remembered part appears.

```ts
type Memory =
  | { kind: 'hold'; ms: number; fall?: number } // a maximum kept, then falling (units a second): peak hold, a meter's max
  | { kind: 'decay'; tau: number } // what was drawn keeps exp(-dt/tau): a scope's afterglow, a harmonograph's figure
  | { kind: 'trail'; count: number } // the last n readings
  | { kind: 'scroll'; ms: number } // columns stacked into an image over this much time
  | { kind: 'accumulate' }; // everything since a reset: a take's histogram
```

The same `decay` is a phosphor's afterglow in the `amber` look and fading ink in `ink`; the same `hold` is a meter's peak line in `flat` and a lit ember in `amber`.
History is not a retro effect: holding a maximum level is the same choice.

### The continuum, as presets

| Widget       | layers: reading → mark (memory)                              | x                              | y                 | projection |
| ------------ | ------------------------------------------------------------ | ------------------------------ | ----------------- | ---------- |
| Scope        | wave → line (decay), each voice → line                       | time (triggered)               | level FS          | cartesian  |
| Waveform     | peaks → band; playhead → needle                              | time (a take)                  | level FS          | cartesian  |
| LevelMeter   | level → bars in zones; level → dots (hold); trigger → needle | channel                        | level dBFS        | cartesian  |
| Spectrum     | spectrum → area (hold, falling); pitch → needle              | frequency Hz, log              | level dBFS        | cartesian  |
| Waterfall    | spectrum → image (scroll), z level                           | frequency Hz, log              | time              | cartesian  |
| Spectrograph | spectrum of a take → image, z level                          | time                           | frequency Hz, log | cartesian  |
| Scalogram    | cwt of a take → image, z level                               | time                           | frequency Hz, log | cartesian  |
| Lissajous    | xy → line (decay)                                            | level FS (left)                | level FS (right)  | cartesian  |
| Harmonograph | forks → line (decay)                                         | level FS (fork x)              | level FS (fork y) | cartesian  |
| Tuner        | pitch → needle (hold)                                        | interval cents                 |                   | cartesian  |
| Wheel        | spectrum → image (scroll), z level                           | frequency, wrapped             | time              | polar      |
| Helix        | spectrum → line (decay)                                      | frequency midi, wrap 12        | level dB          | spiral     |
| Fifths       | chroma → bars (hold)                                         | frequency midi, wrap 12 step 7 | level dB          | polar      |
| Piano roll   | events → rects, z velocity                                   | time                           | frequency midi    | cartesian  |

Between the rows, one choice apart: a tonal spectrum (a wrap), a spectrum with afterglow (`decay`), a polar scope, a sideways waterfall (x and y swapped), a spectrograph with the take's notes over it (a second layer on the same pitch axis).

### Four layers of code per view

1. the reading (pure; its state an explicit object);
2. the projection (pure: units, wraps and the three projections, and their inverses);
3. the renderer, **canvas 2D**: it draws on any `CanvasRenderingContext2D`-like context and touches nothing else of the DOM, so it can run on an `OffscreenCanvas` in a worker;
4. the look (decision 003).

### Settled for now

- **The piano roll is a viewer**: a layer of events, not editable; an editor is a layer over its `overlay` (decision 005).
- **The harmonograph's forks run on the main thread**, as Quintenzirkel's do: a frame of them is inside the 400 × 400 figure's 0.83–1.33 ms (decision 003); moving them off it is #20.

## Refused, as the test of the refusal

- A layer with a dimension the frame lacks: a spectrum's `level` on a frame of time against frequency with no `z`.
- A wrap with a step other than 1 on a continuous reading: a spectrum on a circle of fifths (chroma is the reading for it).
- `events` drawn as a `line`: notes are rectangles or dots.

## Why not the others

- **A widget for each view, sharing helpers**: what the family has now, three times over; the views between the named ones stay unwritable without a new widget.
- **One mark per view**: most real views are several marks on one frame, and stacked views keep their axes in step by hand.
- **Composition as the source of truth** (`<Frame><Layer …/></Frame>`): idiomatic, but not data: it can't be saved, checked before it draws, or sent to a worker; components may still be written as a way of building a spec.
- **Axes by named quantity** (`frequency`, `pitch`, `cents`, …): a closed list that every new reading edits, and Hz and midi as two quantities that cannot share an axis.
- **A grammar of graphics in full** (Vega-Lite's or Observable Plot's shape): built for data at rest, with no live source, no memory and no beam, and far more than these views need.
- **WebGL from the start**: no view in the family uses it, the surveyed canvas views fit their budgets, and a canvas renderer can move to a worker first (decision 004).

## Consequences

- The presets table is the presets' test: each row builds a spec `<Plot>` accepts; the three refused cases are refused with a message.
- Every spec round-trips through JSON unchanged.
- Since #7 the renderer draws `spectrum` (area or line, a hold falling at 1.1 of the range a second, folded onto one octave on request), `pitch` (a needle), `spectra` (the waterfall, its image scrolled with `copyWithin`) and `spectrogram` (a take's, from the analysis worker, a finer span drawn over the whole); two rows join the table, a spectrum's wheel (`polar`) and its fold (`Tonal spectrum`).
- A polar frame draws its graticule as rings at y's ticks and spokes at x's; an image on a polar frame (the `Wheel` preset) is refused with a message until #8.
- A cartesian frame labels its ticks at most one per 64 CSS px across and 18 px up, and none past its end; a tick whose label is dropped keeps its line (`ticksOf`, #31).
  `tools/labels/e2e.mjs` measures it at 390 and 1440 px in headless Chromium, by hand (about 10 s), with the y labels clear of a handle (decision 005) and the level meter's caption on 2 lines at 90 px and 1 from 200 px (#32).
- A new view is first tried as a spec; a new reading, mark, memory or projection is the change, a new widget only a name for a spec used often.
- Sources lifted: quintenzirkel `src/4-ink/` @ 5166260, jambot `packages/spectrum` and `apps/web/src/tune/` @ cd60e46, cell-studio `src/ui/ScopeView.svelte`, `SpectrumWheel.svelte`, `src/layout/spectrum.ts`, `src/layout/timeview.ts` @ c9da3f3, cells `src/engine/time/` and `src/engine/helix.ts` @ 62fee57, each named in its file when it lands.
- A level meter's bars are in zones when the layer names its threshold (`options.zones`): the beam's colour up to the trigger, the warning's over it, hot from 3 dB under full scale (`HOT_DB`, yggi/cell-universe#31); its widget latches a clip, the input's own at full scale or only the gain's, bound as `clip`, and shows armed or previewing, the take's state in words and the release counting down.
