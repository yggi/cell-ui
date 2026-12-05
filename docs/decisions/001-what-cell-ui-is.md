# 001 · What cell-ui is: the family's shared views and components, audio first

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "it will hold all (shared) ui views and components, complementing webmidi. piano keys, piano roll view from jambot/cell-studio, tuner from jambot. potentially cell-studio wheels. we start with audio, open issues for the others"; "jambot should eventually take from cell-ui, studio also. we start with the blank universe as a testing ground").

## Context

Four projects draw audio and notes, each its own way: Quintenzirkel a scope, a spectrum, a waterfall and the only harmonograph; Jambot a tuner, a spectrum, a waterfall and a level meter; Cell studio a scope of five modes, spectrum wheels and a time view; cell-universe a sample's waveform.
None of them can take another's: Cell studio's views read its graph's context, Quintenzirkel's read its page's globals, Jambot's are inline in a screen.
cell-universe needs a recorder's views next, and its decision 014 asks that a primitive several apps need go to a family package.

## Decision

- **cell-ui holds the family's shared views and components**, beside webmidi: webmidi says what a device is (ports, panels, a keyboard's layout as data), cell-ui draws signals and notes.
- **Audio views first** (scope, waveform, level meter, spectrum, waterfall, spectrograph, harmonograph, Lissajous, scalogram); then keys, the piano roll, the tuner and Cell studio's wheels, each an issue until it is built.
- **cell-universe is the first consumer and the testing ground**; Jambot and Cell studio take their views from here after it, each by an issue in its own repository once a tag has what it needs.
- **One package, three layers**: `@yggi/cell-ui/dsp` pure (no host types, as cells' and cell-universe's cores), `@yggi/cell-ui/web` the browser without Svelte, `@yggi/cell-ui/widgets` the Svelte 5 views.
- **Shipped as source at a tag** (`github:yggi/cell-ui#vX.Y.Z`): TypeScript and Svelte compiled by the consumer's Vite, as the family's other packages are consumed; Svelte 5 a peer; no runtime dependencies.
- **A view knows no app**: it takes taps (live samples), buffers, events and plain props, and its colours are `--cell-ui-*` tokens an app maps; an app's theory, context and stores stay the app's.

## Why not the others

- Each app keeping its own: the same scope trigger, log axis and colour ramp written three times, and cell-universe a fourth.
- One package for each view: a family of a dozen tags to move together, for views that share one frame loop, one set of axes and one theme.
- Built JavaScript instead of source: a build step and its output to keep in step, for consumers that all compile Svelte themselves.

## Consequences

- The roadmap is [#15](https://github.com/yggi/cell-ui/issues/15); decisions 002 (the Plot), 003 (looks) and 004 (never block audio) shape every view.
- Words new to the family are written in the hub's glossary before a file here carries them: _tap_, _take_, _trigger_, _release_, _armed_, _preview_, _plot_, _reading_, _mark_, _memory_, _look_.
