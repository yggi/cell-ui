# 014 · The faces, the meters and the atlas: tier 4 of the ui layer, the meters on cell-ui's dsp

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-18: "go ahead with tier 4, one pr") · Builds on [004](004-never-block-audio.md), [009](009-the-ui-layer.md), [012](012-the-marks-and-controls.md) and [013](013-the-app-machinery.md)

## Context

After tier 3, cell-universe's staged `src/ui/` still held three kinds of thing cell-ui had no home for yet.
Device faces: a gauge and a lamp (its decision 089), a status grid (174), a matrix of two axes (177), a device's lights (164), a patch's picture (165) and a transposition (069). They import nothing but the layer.
Live meters: a recorder's flow (093, 110) and many lanes, drawn by hand on canvases with their own loop, their own level maths beside cell-ui's `dsp/level.ts`, and a structural copy of cell-ui's `Tap`.
The atlas of sounds (103): about 1,600 lines of view and geometry, which knows no audio but is a picture, not a control.
The sampler's rails (`TimeRail`, `LevelRail`, `RailHints`, `SectionStrip`, `SliceCards`, `level.ts`, `scale.ts`) overlap cell-ui's edit layers (decision 005), so 009 left them there.

## Decision

1. **The faces go to `ui`**: `Gauge`, `Lamp`, `StatusGrid`, `Matrix`, `LedGrid`, `PatchIcon` and `Transpose`, lifted from cell-universe @ ade2198. Their shapes (`StatusItem`, `StatusAction`, `MatrixAxis`, `PatchIconSketch`) are types in `ui/types.ts`.
2. **One state word holds** (012): `Gauge`, `Lamp` and a `StatusItem` take `tone: Tone` where they took `state` (`normal` is `on`); `working` is not a tone but a flag, `busy`, that puts it on the turning hairline.
3. **Every word is a prop** (012): `StatusGrid`'s `words` (its ⋯ menu and Open), `PatchIcon`'s `label`, `Transpose`'s `inSemitones`, the atlas's `tools`, `read` and `of`, the flow's and the lanes' `words`, each with an English default.
4. **The meters stand on cell-ui's layers**: the level maths (`FLOOR`, `ZONES`, `reach`, the log of age, the dB words) is `dsp/levels.ts`, with `dsp/level.ts`'s `dbOf`; the canvas meter is `web/meter.ts` on `fitCanvas`; `LiveFlow` and `LevelLanes` are widgets that take a `Tap`, draw on the one frame loop (`onFrames`, 30 a second at most, so decision 004's ladder can slow them), read their colours again on `onThemeChange` instead of every 2 s, and `LiveFlow`'s held peak is `Ballistics` (held 1.5 s, falling 20 dB a second). Their silent zone is `--cell-ui-cool`, a ui token (dark `#5cc8ff`, light `#0a6fa8`), and `tools/ui.test.ts` holds every widget to the tokens named.
5. **The atlas is a widget**: `Atlas`, `AtlasMini` and its geometry in `widgets/atlas/`, exported with `AtlasPoint`, `AtlasShape` and `AtlasView` (named apart from the glyphs' `Shape`); its tools come from `ui`.
6. **The sampler's rails stay cell-universe's**, to be reconciled with the edit layers there rather than lifted beside them.

## Why

- A meter that runs its own `requestAnimationFrame` is outside the frame budget decision 004 keeps; on `onFrames` the ladder can slow it with every other view.
- Two `dbOf`s and two `Tap`s would drift; a consumer that hands `LevelMeter` a tap can hand `LiveFlow` the same one.
- The atlas is a view of sounds, as the widgets are, and it is large; `ui` stays the small parts an app arranges.

## Consequences

- `node tools/faces/e2e.mjs` runs the faces, the flow, the lanes and the atlas on the demo in headless Chromium (`demo/FacesDemo.svelte`, `demo/LiveDemo.svelte`).
- cell-universe moves these imports to the tag that ships them and deletes its staged copies, renaming as 2 says (`state` → `tone`, `working` → `busy`), `LiveSource` → `Tap`, `FlowClip` → `Clip`, `fit` → `fitContext`, and the types from the components' module scripts to the layers' indexes.
- With this, every tier of the staged layer is lifted but the rails.
