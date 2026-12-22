# 022 · An axis cut into zones

**Date:** 2026-12-22 · **Status:** proposed (step 3 of cell-universe's decision 193, whose owner said "Yes, all six steps" on its mockups, 2026-12-22) · Builds on [009](009-the-ui-layer.md), [010](010-played-controls.md) and [021](021-controls-through-a-surface-a-front-panel.md)

## Context

cell-universe gets two processors that split: Arrange a score's notes over instruments (by key, by velocity), Crossover a sound into bands.
Both faces are one picture: an axis, named zones on it in their parts' colours, and an edge between two zones that a hand drags.
Nothing here draws that: `Region` and `Markers` edit a recording's time, and know its view.

## Decision

1. **`Zones` is a played control of the ui layer**: `zones` (a name and a colour each), `edges` (where each zone but the last ends, a share of the axis 0 … 1), and one intent, `onmove(i, x)`, between `onpress` and `onlift`. With no `onmove` it is a readout.
2. **What the axis shows is the app's**, drawn under the zones as `children`: `Keys`, a `Spectrum`, a picture of its own. Every press but an edge's goes through to it, so the keys under a split are still played.
3. **An edge stays between its neighbours**, a zone never narrower than `least` (0.02 of the axis unless said); where the app names `stops`, an edge stands on one of them and each zone holds one at least. The maths is pure (`ui/zones.ts`: `edgeAt`, `edgeKey`).
4. **`keyStops(low, high)`** (widgets) gives a keyboard's keys as stops: where each key starts, its note the first of the zone over it.
5. **An edge is a slider and a slot**: the arrows move it a step or to the next stop, Page Up and Down a coarse step, Home and End as far as it goes, a double press to its `rest`; a controller turns it as it turns a knob (decision 021).
6. What the share means is the app's: a note, a velocity, a frequency on a log axis. `read` words it on the edge.

## Why

- One control for four axes (keys, velocity, frequency, whatever comes) keeps the two processors' faces the same to a hand, and leaves the units where they are known.
- Edges, not ranges: zones that share an edge can neither overlap nor leave a gap, so nothing falls between two parts.

## Consequences

- Additive: no tagged API changes. Version 0.17.0.
- Zones that overlap (two instruments on one stretch of keys) can't be drawn by it; that is a layer, not a split.
- Adding and taking off a zone is the app's, beside it: the zones come from its parts.
