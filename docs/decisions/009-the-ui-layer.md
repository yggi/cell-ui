# 009 · The ui layer: the controls, the layout set and their helpers, lifted from cell-universe

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-06 on #26: the app components that know no library go in a new layer, `@yggi/cell-ui/ui`; 2026-12-18: lift cell-universe's staged layer tier by tier, the foundation first) · Amends [001](001-what-cell-ui-is.md)

## Context

cell-universe staged its components for this layer in its own `src/ui/` (its decisions 061, 107 and 178): about 65 files that import nothing but themselves and Svelte, every word a prop, every singleton an instance the app hands in, every colour a `--cell-ui-*` token, held by a test.
#26 planned the layer from an older survey of six components and asked for this decision first, since 001 named three layers.
webmidi's panel controls and patchbay are to be drawn on the same controls (yggi/webmidi's unification with cell-ui), so the tokens and their names are the contract both take.

## Decision

- **A fourth layer, `src/ui/` (`@yggi/cell-ui/ui`)**: Svelte 5 controls, marks and arrangements with no audio. It imports nothing but itself and Svelte (`tools/ui.test.ts`), so it needs neither `dsp` nor `web`; a view that does is a widget.
- **Its look is tokens beside the views'**: `UI_TOKENS` (`src/ui/tokens.ts`) names the surfaces, lines, text, accent, states, radius, control heights, the spacing scale, an easing and the fonts. None repeats a view's token (decision 003), held by the test.
- **`controls.css` draws the bare controls** (a button, a field, a select, a box, a slider, a file picker, a busy mark, a segmented choice, a chip, a count, a dot) under `:where(.cell-ui)`, no heavier than the element, so an app's rule wins. It gives every token a dark default on `:root` and a light one under `.cell-ui-light`; an app puts `cell-ui` on its root and maps the tokens, or takes the defaults.
- **`layout.css` is the layout set** (cell-universe decision 107): one spacing scale (`--cell-ui-space-1` to `-6`), and six arrangements, each a class and a component (`Stack`, `Row`, `Grid`, `Split`, `Pane`, `Bar`), wrapping by their least width rather than by breakpoints.
- **The helpers the components share** are exported too: `stepIndex` and `nudgeOf` (keys), `follow` (a pointer to its release), `clamp` and `signed`, `space`, `typing`, `inView`, `Tone`, and the glyphs with `Glyph`.
- **Lifted in tiers**, each a pull request and a tag: this foundation first; then the marks and controls; then the tree, notices, dialogs and palette of #26. Components that overlap a widget or webmidi (the keyboard, the pads, the meters, the chromatic hairline) are unified before they move rather than lifted beside what is here. The sampler's rails stay cell-universe's.
- **A token arrives with the component that reads it**: cell-universe's `--cell-ui-cool` (a rail's mark) and `--cell-ui-spectrum` (the hairline) are left out until those components come, and are named then.

## Why not the others

- One component a pull request, as #26 first planned: about 60 reviews and tags for a set whose parts share one stylesheet and one set of helpers.
- Letting the layer import `web`'s tokens or `dsp`: the controls need neither, and a layer that imports nothing is one webmidi's components can sit on without the audio views.
- Global classes such as `.ghost` or `.label` shipped bare: an app's class of the same name would be painted by them; everything here is `cell-ui-*` or under `:where(.cell-ui)`.

## Consequences

- cell-universe moves each tier's imports to `@yggi/cell-ui/ui` at the tag that ships it and deletes its staged copies; its theme.css keeps mapping the same token names.
- webmidi maps its own `--wm-*` look onto these tokens and builds its panel controls on this layer.
- The demo shows the controls and the arrangements in both themes.
