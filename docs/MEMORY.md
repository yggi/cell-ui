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
- 002 · The Plot (proposed): a view is six choices (source, reading, frame, mark, memory, look), drawn by one `<Plot>`; a reading is pure and yields a curve, a figure, a column or a grid; the named widgets are presets of it, a continuum between them · → decisions/002-the-plot.md
- 003 · Looks (proposed): a look is `--ui-*` tokens and a beam model (brightness by dwell, a hot core, afterglow by a time constant, two-component phosphor, no residue); bloom and glass as CSS layers; `flat`, `amber`, `phosphor`, `p7`, `ink` · → decisions/003-looks.md
- 004 · Never block audio (proposed): views pull the newest samples, a recorder bypasses the main thread, history catches up at most 100 ms then marks the gap; one frame loop with a 6 ms budget and a four-rung ladder down and up; heavy readings in a worker, newest wins · → decisions/004-never-block-audio.md
