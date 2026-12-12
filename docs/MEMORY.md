# Memory

Entrypoint for humans and agents: slow-change, shared knowledge about cell-ui. The full hierarchy is [INDEX.md](INDEX.md).

## The project

The family's shared views and components, Svelte 5, complementing [webmidi](https://github.com/yggi/webmidi) (ports, devices and panels as data).
Audio views first, then keys, the roll and the tuner; Cell studio's wheels after, an issue on the roadmap, [#15](https://github.com/yggi/cell-ui/issues/15).
What has landed: `dsp` (edits along an axis, the harmonograph's forks and the phosphor a figure is kept in, the FFT, bands, levels and ballistics, the trigger, peaks, the OKLab ramp, pitch, pitch colour, signals, a take's spectrogram and scalogram, units and projections, the Plot's spec and presets, notes indexed for a roll, a tuner's reading), `web` (taps, the one frame loop and its ladder, tokens and looks, the renderer, the analysis worker) and twelve widgets, `Scope`, `Waveform`, `LevelMeter` (#5, #6, v0.1.0), `Spectrum`, `Waterfall` and `Spectrograph` (#7, v0.2.0), `Lissajous` and `Harmonograph` (#8, with the looks complete: dwell, p7, both blooms), `Scalogram` (#9), `Keys` (#10), `Roll` (#11) and `Tuner` (#12); the edit layers `Region`, `Markers` and `Ramps` over any of them (#25).
`npm run demo` shows each on test signals or the microphone, with its cost a frame.

## The family

The hub is [yggi/music-commons](https://github.com/yggi/music-commons).
[cell-universe](https://github.com/yggi/cell-universe) is the first consumer and the testing ground (recording, a recording's page); [Jambot](https://github.com/yggi/jambot) and [Cell studio](https://github.com/yggi/cell-studio) take their views from here after it.
[Quintenzirkel](https://github.com/yggi/quintenzirkel) is a source, never a consumer: it has no dependencies by rule.
The views were gathered from all four (surveyed at jambot cd60e46, quintenzirkel 5166260, cell-studio c9da3f3, cells 62fee57, cell-universe 79dc46d); each lifted file names its origin.

## Decisions

One line each; the record has the rationale. → [decisions/](decisions/README.md)

- 001 · What cell-ui is: the family's shared views and components beside webmidi, audio first; source by tag, no runtime dependencies, three layers with a pure one; views take taps and plain props, never an app · → decisions/001-what-cell-ui-is.md
- 002 · The Plot (proposed): a view is a frame and layers, a spec of plain data; axes by dimension and unit (log Hz is linear midi, a wrap is a pitch class, a step a circle of fifths); cartesian, polar and spiral projections; a reading pure, yielding a curve, a figure, a column or a grid; memory the history, the look its presentation; the named widgets presets of it (`dsp/axis.ts`, `dsp/plot.ts`, `web/render.ts`; Scope, Waveform, LevelMeter drawn since #6; Spectrum, its wheel and its fold, Waterfall and Spectrograph since #7; Scalogram since #9) · → decisions/002-the-plot.md
- 003 · Looks (proposed): a look is `--cell-ui-*` tokens (named once in `web/tokens.ts`) and a beam model: brightness by dwell in 8 buckets, a hot core, afterglow by the layer's decay, a two-component phosphor if measured fit, no residue; bloom both ways, `auto` picking the cheaper on the device; pitch coloured by the hub's `pitch-colour` v1 by default (`dsp/pitch-colour.ts`), level-only images by OKLab ramps, magma-like; a figure's memory floats with light as alpha, so no residue (`dsp/phosphor.ts`); `css` bloom the compositor's drop-shadow; `flat`, `amber`, `phosphor`, `p7`, `ink` · → decisions/003-looks.md
- 004 · Never block audio (proposed): views pull the newest samples, a recorder bypasses the main thread, history catches up at most 100 ms then marks the gap; one frame loop with a 6 ms budget and a four-rung ladder down and up; heavy readings in the one analysis worker (`web/worker.ts`), one request a view, newest wins · → decisions/004-never-block-audio.md
- 005 · Edits are layers over a view (proposed): a view draws, a layer in its `overlay` edits, the app owns the values; `Region`, `Markers`, `Ramps` along a cartesian x axis, DOM over the canvas so a drag never redraws; every handle a slider (`data-handle`, arrows 1 % of the view, Shift 10 %), 16 CSS px, 32 coarse; `dsp/edit.ts` pure (#25) · → decisions/005-edits-are-layers-over-a-view.md
- 006 · The scalogram is a multirate Morlet bank (proposed): a Morlet wavelet, 20 cycles wide, on each of the spectrogram's bands, read at each column on a pyramid of the take halved an octave at a time, so no kernel is past about 200 taps; the spectrogram's grid, bytes and worker; a 30 s take in 0.66–0.79 s in the worker; chosen over a CWT by FFT, about 70 s (`dsp/cwt.ts`, #9) · → decisions/006-the-scalogram-is-a-multirate-morlet-bank.md
- 007 · Keys, the roll and the tuner (proposed): keys placed by the app (webmidi's `keyboardLayout` through `keysAcross`, or `keysDown` rows) and drawn here, a finger a key, one tab stop, `--cell-ui-key-*` tokens; the roll a Plot of `events` from a `NoteIndex`, 10,000 notes at 60 fps, its edits the app's callbacks; the tuner a cents value, its pitch McLeod's in the analysis worker every 50 ms, held 6 looks, ±3 cents in tune, a look under 1 ms of the page (#10, #11, #12) · → decisions/007-keys-roll-and-tuner.md
- 008 · A roll colours by group (proposed): a note's optional `group` (an app's part, voice or track), `colour: 'group'`, each group `groupHex`'s hue, the golden angle apart from a blue, one saturation and lightness; a note of none in the beam; exported for an app's legend (cell-universe#235) · → decisions/008-a-roll-colours-by-group.md
