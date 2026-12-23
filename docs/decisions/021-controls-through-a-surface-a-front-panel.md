# 021 · Controls through a surface: numbered slots and a front panel

**Date:** 2026-12-21 · **Status:** proposed (cell-universe's owner, 2026-12-21: "each element with a face has a 'frontpanel' toggle ... all faces with panel toggled on are shown in the frontpanel-rack, between the stage table/graph and the keyboard/pads control surface ... an extension of the surface mechanism itself", cell-universe decision 190) · Builds on [010](010-played-controls.md) and [011](011-one-surface-keys-and-pads.md)

## Context

A surface (decision 011) finds the notes under each finger by the regions that carry them (`data-note`), so the keys and the pads are layouts of one core.
A stage's faces (an instrument's knobs, a processor's) are played too, by hand and from a controller; cell-universe gathers the faces it toggles onto a front panel between its stage and its keys.
A controller learned to each knob of each face would have to be learned again for every play.

## Decision

1. **A panel's controls are its numbered slots** (`ui/slots.ts`): an element that says `data-slot`, numbered in document order within its panel from 1 (`slotsIn`), one inside a hidden element passed by. A controller learned once to slots 1 … n turns whatever stands in them.
2. **A slot is turned by an event dispatched on it** (`TURN`, `turnSlot(root, n, { x } | { by })`): to a value 0 … 1, or by a step from where it stands (a relative encoder's), clamped (`turned`). The control answers by its own `onmove`, as a hand on it would, so an app's handler is the only one.
3. **`Knob` and `Fader` are slots** (the `slot` action, which reads the control's value and `onmove` at each turn); another control becomes one by the same action.
4. **`FrontPanel`** is the rack: its modules in a row that wraps, each slot's number shown beside it (`numbered`), the slots told as they change (`onslots`), and `turn(n, t)` and `slots()` for the app. **`PanelModule`** is one module: a face under its name and kind, its colour at its edge, `pinned` where it is always there (what the keys play), else `onclose` takes it off; `lit` its activity light in its tint, lit while what it plays passes (left out, no light).
5. Which modules stand on the panel, and what a controller's messages map to, is the app's (cell-universe keeps a stage's toggle in its play, its decision 190).

## Why

- **Learned once**: slots are positions, so the panel's order is the mapping, and toggling a face onto the panel is all the learning a play needs.
- **One path**: a turn from a controller goes through the control's own `onmove`, so it moves exactly as a hand would, and nothing in the app has to know whether a hand or a controller moved it.
- **Found by the document, as notes are by the point**: the panel holds no list of its controls; whatever a face draws is a slot.

## Consequences

- Additive: no tagged API changes; `Knob` and `Fader` gain `data-slot` on their element.
- A slot numbered while its module is being laid out is numbered again as the panel's elements change (a `MutationObserver`).
- An XY pad (two values) and a toggle become slots once a consumer needs them.
