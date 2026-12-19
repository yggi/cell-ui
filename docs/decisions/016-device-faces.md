# 016 · A device's face: the hub's face contract, laid out here and drawn by `DeviceFace`

**Date:** 2026-12-19 · **Status:** proposed (the owner, 2026-12-18: "contract in hub", cell-universe's `DeviceFace` into cell-ui; 2026-12-19: "go ahead with the face-contract") · Builds on [009](009-the-ui-layer.md)

## Context

A device's face (cell-universe decision 047) is one file read by three: cell-universe draws it with CSS's grid, microcell's fifth draws its 1280 × 720 screen from it in C++ (`ui/face.h`), and its grid was laid out twice with nothing checking they agree.
The hub's face contract, version 1 (yggi/music-commons#97 @ ecf80f1), fixes its shape, its problems in words, and its areas and parts' controls in whole pixels, from microcell's rule.
Here, "face" is that layout; 014's "faces" are the marks a device's state is drawn with (the hub's glossary).

## Decision

- `ui/face.ts` is the contract: the `Face<P>` shape (a part any panel-like `P`, webmidi's `Panel` in cell-universe), `faceProblems`, `layoutFace`, `layoutPanel` and `partColumns`, run against a copy of its vectors and fifth's face (`face.vectors.json`, `face.lifted.json`).
- `ui/DeviceFace.svelte`, lifted from cell-universe: the choice keys, idle keys, the screen line and the parts; a part drawn by the app's `part` snippet and the screen line by `screen`, so it knows no MIDI and no webmidi; the choice a bindable `value`, `onchange` told the choice left so an app silences what it held.
- It fits its pane by CSS's grid, as cell-universe drew it; given a `size` it is a preview at the device's own pixels, each area where `layoutFace` puts it, with the device's `gap` and `auto` widths.
- The atlas's shade (`shadeStops`, 014) draws its hues in OKLCH as pitch-colour v2 does (015), a strength its share of the most vivid chroma, since the hues it is given are v2's; it was the last view drawing a pitch's hue as HSL.
- `tools/faces/e2e.mjs` checks a choice and the preview's areas against the contract on the demo.

## Consequences

cell-universe draws its faces with this one and its own part snippet (webmidi's `PanelView`), and runs the vectors against its `faceProblems` until it takes cell-ui's.
A face drawn in a browser by CSS may differ from the device's by a pixel; the preview and the device do not.
