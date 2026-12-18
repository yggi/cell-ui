# 013 · The app machinery: tier 3 of the ui layer, its state plain TypeScript, #26's bounds held

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-18: "go, tier by tier"; #26's bounds, 2026-12-05) · Builds on [009](009-the-ui-layer.md), [011](011-one-surface-keys-and-pads.md) and [012](012-the-marks-and-controls.md)

## Context

#26 asked for the app components cell-universe built that know no library, so Jambot and Cell studio need not build them again: a tree, notices, dialogs, a palette and a tag editor. It set two bounds, measured on the demo: a tree of 5,000 open rows moving its focus in under 16 ms a key, and a palette filtering 5,000 commands in under 8 ms a keystroke.
cell-universe staged them in its `src/ui/` with facets, a chooser, a splitter and the waveicon's drawing. Its notices and dialogs were rune modules (`.svelte.ts`), which decision 011 found a consumer's Vite cannot pre-bundle.
As staged, neither bound held. Every row of the tree reran when the tab stop moved, and the palette drew every match.

## Decision

1. **Tier 3 lifts** from cell-universe @ ade2198: `TreeView` and `TreeEntry`, `Notices` with `Toaster` and `NoticeList`, `Dialogs` with its view `DialogHost`, `Palette`, `commands` (a surface's keys), `TagEditor`, `Facets` with `facets`, `Chooser`, `Splitter` and `Waveicon`.
2. **Their state is plain TypeScript**: `Notices` and `Dialogs` keep private fields, and their getters follow `createSubscriber` (`svelte/reactivity`). A component reading them updates as a rune would, and the package still ships no rune module.
3. **The tree holds its bound**: each row's tab stop and drop mark is a derived of its own, so moving the focus reruns two rows, not 5,000. A row out of sight is neither styled nor laid out (`content-visibility: auto`).
4. **The palette holds its bound**: each command's words are lowered once, not at each keystroke. At most `most` (50) matches are listed, and the rest are counted in a line (`more`) and found by typing on.
5. **The decisions of 012 carry on**: a `TreeEntry` takes `Tone` (`quiet` and `normal` become `off` and `on`); a choice made says `onchange` (`Chooser`'s `onchoose` is renamed); every word is a prop (`Facets`' Clear, and `Chooser`'s filters and All). The shapes they take are types in `ui/types.ts`. The palette's is named `PaletteCommand`, apart from `commands`' `Command`.
6. **A notice's kind is `NoticeTone`** (`ok`, `info`, `warn`, `error`): what a message is, not how a thing stands, so it is not `Tone`.
7. **What is the sampler's stays cell-universe's**: `commands`' `sliceOfNote` is left there.

## Why

- A view that knows no app is useful to Jambot and Cell studio only if it holds at their sizes, so #26's bounds are checked, not assumed.
- `createSubscriber` gives a plain class the reactivity a rune class has, so the rule of 011 costs a consumer nothing.

## Consequences

- `node tools/app/e2e.mjs` checks the bounds on `demo/app.html`, which holds the machinery alone. The time measured runs to the end of the handler, Svelte's flush and the layout it forces, not the paint after. On this container: the tree about 4 ms a key, the palette about 5 ms a keystroke. A run timing to the next task, the page's frames included, read about 10 ms for both.
- cell-universe moves these imports to the tag that ships them, renaming as 5 says, and deletes its staged copies.
- Tier 4 (the atlas, the meters and live flow on cell-ui's dsp, the device faces) remains, item by item.
