# 005 · Edits are layers over a view

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06, on cell-universe's sample editor: "the situation is similar to pianoroll, putting an edit/interaction layer on top of the view-widget"; "go ahead with 25").

## Context

Decision 002 makes every view a viewer and leaves editing for later ("an editor later shares its frame and its drawing").
cell-universe's sample editor was the first to need one: a region dragged over a take, its fades, its cuts, on `Waveform` and `Spectrograph` with one view.
It drew them as `TrimLayer` in each view's `overlay` (its decision 028), taking only the geometry, seconds and callbacks, so nothing in it was the app's.
The piano roll's editing (#11) is the next case: notes moved and resized over a view of them.

## Decision

**A view draws, a layer edits, the app owns the values.**

- **Where layers go:** an edit layer is a component placed in a widget's `overlay`, given the frame's `Geometry`.
  It draws in DOM elements over the canvas, so moving a handle never redraws the view.
- **Values and changes:** every value is in the axis's own unit. A change comes back through a callback (`onchange`), and the app writes the value back as a prop.
- **The layers:**
  - `Region` gives two edges, the outside shaded.
  - `Markers` gives points placed by a tap while `placing`, dragged, and deleted by key.
  - `Ramps`, drawn only, gives a ramp at each end of a region.
- **The maths is pure:** a pointer read back as a value, a key's step, an edge or a marker moved (`dsp/edit.ts`).
  The pointer and keys a handle shares are in `widgets/edit/handle.ts`.
- **Every handle is a slider:**
  - It is `data-handle`, so a widget's pan leaves it alone, and only the handles stop the pan.
  - It is focusable, with `role="slider"`.
  - The arrows step it 1 % of the view, Shift 10 % (as far on a log axis as a linear one, the step being a fraction of the view). Home and End take it to its bounds, and Delete removes a marker.
- **Sizes and tokens:**
  - A handle is 16 CSS px wide to grab, 32 on a coarse pointer.
  - Three tokens colour the edit layers: `--cell-ui-shade`, `--cell-ui-handle` and `--cell-ui-marker` (decision 003).
  - `Plot` gives their look's values as `--cell-ui-look-*`, so a token an app maps still wins.
- **Scope:** layers edit along a cartesian frame's x axis. Editing along y, and the piano roll's notes, are #11's.

## Why not the others

- **The edit inside each widget** (`Waveform` with a `selection` prop): a view would learn what an app edits, against decision 001's "a view knows no app", and each widget would grow its own copy.
- **Drawing the edit on the canvas**: a handle's move would redraw the take, and the canvas has no focus, no roles and no pointer capture to give a handle.
- **One editor component with every kind of mark**: an app wanting only markers would take a region's props too; layers stack in one overlay instead.

## Consequences

- `tools/edit/e2e.mjs` checks the bounds in headless Chromium, by hand, not in verify (about 15 s):
  - handles 16 and 32 CSS px;
  - a drag landing within 1 CSS px of the pointer;
  - 0 canvas draws of either view while dragging;
  - the keys' steps, a marker placed, dragged past another and deleted;
  - the view still panned off the handles.
- cell-universe replaces its `TrimLayer` with these at the tag that ships them.
- Under an overlay a plot's y labels sit 20 CSS px in from the left, clear of a handle resting at the edge (16 px to grab, 32 on a coarse pointer, centred on it; #30).
