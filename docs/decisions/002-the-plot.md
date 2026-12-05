# 002 · The Plot: one view of six choices, the widgets its presets

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "think about the general shape of the audio instruments, they all basically map 2 axis with different options/readings. try to keep it as general as reasonably possible. ideally, it should enable a whole continuum of Widgets from a 'meta-widget'").

## Context

The family's audio views (surveyed for decision 001) differ less than their code does.
A scope, a spectrum and a level meter each draw one quantity against another at one instant; a waterfall stacks a spectrum over time; a harmonograph traces two signals against each other; Cell studio's spectrum wheel is a waterfall bent round a circle; a piano roll is notes over time and pitch.
Written one by one, each repeats the axes, the scaling, the frame loop and the theme, and a view in between (a spectrum with afterglow, a polar scope) is a new widget each time.

## Decision

**A view is six choices**, and `<Plot>` draws any product of them a reading supports:

```ts
interface PlotSpec {
  source: Tap | Take | Events; // live samples, a whole buffer, or notes
  reading: Reading; // what is computed from the source
  frame: { x: Axis; y: Axis; z?: Axis; coords: 'cartesian' | 'polar' }; // z: brightness or colour; polar: x the angle, y the radius
  mark: 'line' | 'band' | 'area' | 'bars' | 'dots' | 'image' | 'needle' | 'rects';
  memory: { kind: 'none' | 'hold' | 'trail' | 'glow' | 'scroll' | 'accumulate'; ms: number };
  look: string; // a named look, decision 003
}

interface Axis {
  quantity: 'time' | 'frequency' | 'level' | 'value' | 'scale' | 'pitch' | 'cents' | 'channel' | 'velocity';
  scale: 'linear' | 'log' | 'db' | 'fold12'; // fold12: pitch class, Cell studio's tonal spectrum
  range?: [number, number];
}
```

**A reading is pure** (`@yggi/cell-ui/dsp`), keeps its state in an object it is handed, says which quantities it gives, and yields one of four shapes:

| Shape  | Is                                                                                 | Readings                                        |
| ------ | ---------------------------------------------------------------------------------- | ----------------------------------------------- |
| Curve  | y over x, at one instant                                                           | wave (triggered), level, spectrum, peaks, pitch |
| Figure | ordered (x, y) points                                                              | xy (L against R), forks (the harmonograph)      |
| Column | values over one axis at one instant; `memory: scroll` stacks columns into an image | spectrum over time, cwt over time               |
| Grid   | a whole image                                                                      | spectrograph and scalogram of a take, events    |

**The frame assigns the reading's quantities to x, y and z**: swapping two rotates a view, `coords: 'polar'` bends it into a wheel, a third quantity on z lights a mark by it.
A reading lists the frames it supports; `<Plot>` refuses any other with a message in the view, never a blank or a guess.

**The named widgets are presets**: a function from a widget's props to a `PlotSpec`, and a thin component around `<Plot>`; a prop given overrides the preset's choice.

| Widget                 | reading  | x                   | y               | z        | mark   | memory        |
| ---------------------- | -------- | ------------------- | --------------- | -------- | ------ | ------------- |
| Scope                  | wave     | time (triggered)    | value           |          | line   | glow          |
| Waveform               | peaks    | time (a whole take) | value           |          | band   | none          |
| LevelMeter             | level    | channel             | level (dB)      |          | bars   | hold          |
| Spectrum               | spectrum | frequency (log)     | level (dB)      |          | area   | hold, falling |
| Waterfall              | spectrum | frequency (log)     | time            | level    | image  | scroll        |
| Spectrograph           | spectrum | time                | frequency (log) | level    | image  | none          |
| Scalogram              | cwt      | time                | scale           | level    | image  | none          |
| Lissajous              | xy       | value (left)        | value (right)   |          | line   | glow          |
| Harmonograph           | forks    | value (fork x)      | value (fork y)  |          | line   | glow          |
| Tuner                  | pitch    | cents               |                 |          | needle | hold          |
| Spectrum wheel (polar) | spectrum | frequency (angle)   | time (radius)   | level    | image  | scroll        |
| Piano roll             | events   | time                | pitch           | velocity | rects  | none          |

Between the rows, one choice apart: a tonal spectrum (`fold12`), a spectrum with afterglow (`memory: glow`), a polar scope, a waveform lit by its level on z, a waterfall that runs sideways (x and y swapped).

**Four layers per view**, each replaceable, so that any of them can move off the main thread (decision 004):

1. the reading (pure; its state an explicit object);
2. the projection (pure: the frame's axes and coordinates to pixels; `LogAxis` and its ticks shared by every frequency axis);
3. the renderer (draws on any `CanvasRenderingContext2D`-like context and touches nothing else of the DOM, so it can run on an `OffscreenCanvas` in a worker);
4. the look (the beam model on the canvas, then CSS layers: decision 003).

**The sources** are three kinds and nothing else: a `Tap` (`{ sampleRate, channels, read(out, channel?) }`, the newest samples, pulled when the view draws), a take (channels and a rate, with an optional playhead), events (notes with times, pitches and velocities). An app makes them; a view never opens a microphone, an `AudioContext` or a store.

```svelte
<Plot spec={...} />                                     <!-- the meta-widget -->
<Scope tap timebase={{ periods: 3 }} />                 <!-- a preset: <Plot spec={scope({ tap, timebase })} /> -->
<Waveform take bind:view playhead overlay={handles} />  <!-- overlay: a snippet given x(frame) and frame(x) -->
```

## Refused products, as the test of the refusal

- `spectrum` on a `time` x with `memory: none` and no `z`: a spectrum at one instant has no time to draw; the view says to use `scroll` or a take.
- `forks` with `coords: 'polar'`: a figure's points are already its own coordinates.
- `events` with `mark: 'line'`: notes are drawn as rectangles or dots.

## Why not the others

- **A widget for each view, sharing helpers**: what the family has now, three times over; the views between the named ones stay unwritable without a new widget.
- **A grammar of graphics in full** (Vega-Lite's or Observable Plot's shape): built for data at rest; it has no live source, no memory and no beam, and is far more than twelve views need.
- **WebGL from the start**: no view in the family uses it, the surveyed canvas views fit their budgets, and a canvas renderer can move to a worker before a GPU is needed (decision 004).

## Consequences

- The table above is the presets' test: each row builds a spec `<Plot>` accepts, and the three refused products are refused with a message.
- New views are first tried as a spec; a new reading, mark or memory kind is the change, a new widget only a name for a spec someone uses often.
- The piano roll (#11) and Cell studio's wheels (#13) come as specs over the same frame, not as separate drawings.
- Sources lifted: quintenzirkel `src/4-ink/` @ 5166260, jambot `packages/spectrum` and `apps/web/src/tune/` @ cd60e46, cell-studio `src/ui/ScopeView.svelte`, `SpectrumWheel.svelte`, `src/layout/spectrum.ts`, `src/layout/timeview.ts` @ c9da3f3, cells `src/engine/time/` @ 62fee57, each named in its file when it lands.
