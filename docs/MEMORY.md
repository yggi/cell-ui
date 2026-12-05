# Memory

Entrypoint for humans and agents: slow-change, shared knowledge about cell-ui. The full hierarchy is [INDEX.md](INDEX.md).

## The project

The family's shared views and components, Svelte 5, complementing [webmidi](https://github.com/yggi/webmidi) (ports, devices and panels as data).
Audio views first; keys, rolls, the tuner and Cell studio's wheels after, each an issue on the roadmap, [#15](https://github.com/yggi/cell-ui/issues/15).
Nothing has landed but the package: three layers (`dsp`, `web`, `widgets`), its gates and its docs.

## The family

The hub is [yggi/music-commons](https://github.com/yggi/music-commons).
[cell-universe](https://github.com/yggi/cell-universe) is the first consumer and the testing ground (recording, a recording's page); [Jambot](https://github.com/yggi/jambot) and [Cell studio](https://github.com/yggi/cell-studio) take their views from here after it.
[Quintenzirkel](https://github.com/yggi/quintenzirkel) is a source, never a consumer: it has no dependencies by rule.
The views were gathered from all four (surveyed at jambot cd60e46, quintenzirkel 5166260, cell-studio c9da3f3, cells 62fee57, cell-universe 79dc46d); each lifted file names its origin.

## Decisions

One line each; the record has the rationale. → [decisions/](decisions/README.md)

- 001 · What cell-ui is: the family's shared views and components beside webmidi, audio first; source by tag, no runtime dependencies, three layers with a pure one; views take taps and plain props, never an app · → decisions/001-what-cell-ui-is.md
  <<<<<<< HEAD
- 002 · The Plot (proposed): a view is six choices (source, reading, frame, mark, memory, look), drawn by one `<Plot>`; a reading is pure and yields a curve, a figure, a column or a grid; the named widgets are presets of it, a continuum between them · → decisions/002-the-plot.md
- 003 · Looks (proposed): a look is `--cell-ui-*` tokens (named once in `web/tokens.ts`) and a beam model: brightness by dwell in 8 buckets, a hot core, afterglow by the layer's decay, a two-component phosphor if measured fit, no residue; bloom and ramps (OKLab, magma-like) chosen by measurement and by eye; `flat`, `amber`, `phosphor`, `p7`, `ink` · → decisions/003-looks.md
  \=======
- 002 · The Plot (proposed): a view is a frame and layers, a spec of plain data; axes by dimension and unit (log Hz is linear midi, a wrap is a pitch class, a step a circle of fifths); cartesian, polar and spiral projections; a reading pure, yielding a curve, a figure, a column or a grid; memory the history, the look its presentation; the named widgets presets of it · → decisions/002-the-plot.md

> > > > > > > ccr-4049ba93-sj5qeq-plot
