# 023 · Knobs that centre and choose; a switch that slides

**Date:** 2026-12-22 · **Status:** proposed (cell-universe's owner, 2026-12-22: "widgets: better pan-knob (centered, "notch" at 0), choice-knob (arp order), toggle switch (arp latch)") · Builds on [010](010-played-controls.md) and [021](021-controls-through-a-surface-a-front-panel.md)

## Context

A stage's faces in cell-universe draw every range as a `Knob` that starts at its left end, a pan included, so a pan's centre is found by eye alone.
A choice of more than a few (an arpeggiator's order) falls back to a `<select>`, which no controller turns and no front panel numbers as a slot.
A flag (an arpeggiator's latch) is a word on a button.

## Decision

1. **`Knob` takes a `centre`** (a share, a pan's 0.5): its arc is drawn from there, a notch marks it, and a drag near it (`DETENT`, 3.5 % of its travel) sticks there; keys and a controller pass through it.
2. **`Knob` takes `stops`**: it takes only those places, evenly over its travel, each ticked; a key moves a stop. A controller's turn lands on the nearest.
3. **`ChoiceKnob`** is a choice turned: `options`, `value`, `onchange`, as `Choice` takes them, drawn as a knob with a stop an option and the chosen one's word its reading. It is a slot (decision 021), so a front panel numbers it.
4. **`Toggle`'s switch takes `look: 'slide'`**: a track whose thumb slides to the right for on, lit in its tint; `'key'`, a key with a light, stays the default.
5. The pure parts are in `ui/knob.ts` (`knobAt`, `knobKey`, `knobArc`, `KnobShape`).
6. **The pointer says how a control moves** (amended 2026-12-22, cell-universe's plan of the same day): a knob and a fader `ns-resize`, `grabbing` while held; a slider `ew-resize`; a button, a switch, a segment and a list `pointer`; a control disabled `not-allowed`.

## Why

- **Felt, not looked for**: a pan's centre is where a hand stops, as a hardware pan's detent.
- **Every choice a slot**: a choice on a knob is turned from a controller as a range is, so a front panel holds all of a face.
- **Additive**: no prop changes meaning; a knob with neither prop is the knob it was.

## Consequences

- `Knob` now calls `onmove` only where its value moves (a stop or the centre it already stands on is no move).
- An app picks the look: cell-universe draws a pan with `centre`, a choice of more than a row's worth with `ChoiceKnob`, a flag with the sliding switch.
