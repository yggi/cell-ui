# 010 · The played controls: a knob, a fader, an XY pad, a button and a switch, lifted from webmidi

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-18: webmidi's UI components are lifted and unified with cell-ui, webmidi imports cell-ui as an optional peer, its `--wm-*` look is dropped, and the controls go in the ui layer, decision 009)

## Context

webmidi's control panels (its decision 005) are drawn by five controls of their own in `src/ui/panels/` (@ a5fb8d5, v0.18.0): `Knob`, `Fader`, `XYPad`, `Toggle`, the keys and the pads, and `drag.ts`, which they share.
The four that are not keys or pads know nothing of MIDI: each takes a value 0 … 1 and says where a hand moves it, so any app can play them.
They were coloured by webmidi's `--wm-*` palette, which every webmidi component repeated in full; cell-ui's ui layer (decision 009) now names a look of tokens for every control.

## Decision

- **`Knob`, `Fader`, `XYPad` and `Toggle` are the ui layer's played controls**, lifted as they were: a value 0 … 1 (an XY pad two, a toggle on or off), `label`, an optional `readout`, and `onpress`, `onmove` and `onlift`, so a hand on a control brackets its moves and an app can leave a held control alone (webmidi's driven controls, its decision 014). A toggle says 1 and 0 through `onmove` as the others say their values.
- **Each finger keeps its control**: a press captures its pointer, so several fingers move several controls at once; the arrows move a value one MIDI step (1/127), Page Up and Down sixteen, Home and End to its ends (`stepValue`).
- **One follow of a pointer**: webmidi's `drag` and cell-universe's `follow` were one function written twice; `follow` keeps both's cases (a capture that throws, a capture lost) and returns its stop.
- **Their look is the layer's tokens**: the line, the raised surface, the text, the accent and the faint light of an off switch; two tokens are added, `--cell-ui-unit` (52 px, a knob's width, a button's, a third of an XY pad) and `--cell-ui-fader` (132 px, a fader's least height). A control's own colour is its `tint` prop, not a token, since it is one control's and not the app's.
- **The keys and the pads are not here**: they become one surface (cell-universe decision 179) and one `Keys` and one `Pads` in `widgets`, built to webmidi's needs too, by a pull request of their own.

## Why not the others

- Keeping them in webmidi: a frontend that wants a knob would take a MIDI layer for it, and cell-universe's sliders and webmidi's faders would drift.
- A bindable `value` in place of `onmove`: a panel's value is the runtime's, moved only when the number on the wire changes; a control that set its own would show a value that was never sent.
- `--cell-ui-tint` as a token: a tint is set on one control, and a token's default resolved at the root would not follow a light part of the page.

## Consequences

- webmidi's `PanelView` takes these from `@yggi/cell-ui/ui` at the tag that ships them and deletes its copies, with its keys and pads moving when the surface lands.
- The demo plays them beside the bare controls, in both themes.
