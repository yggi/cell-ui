# 019 · A step grid: a roll counted in steps, edited by intents

**Date:** 2026-12-21 · **Status:** proposed (the owner, 2026-12-21: "edge markers and step grid", #57) · Builds on [005](005-edits-are-layers-over-a-view.md), [011](011-one-surface-keys-and-pads.md) and [018](018-a-roll-on-placed-rows.md)

## Context

`Roll` is a viewer: a tap reports what is under it, and the app edits.
Jambot (`Rhythm.svelte`: a kit's bar, the band's hits as dots under a pattern of one's own, the step heard lit) and Cell studio (`PianoRoll.svelte`: a braid's steps on piano rows, a tap toggling, a drag lengthening, a keyboard cursor, ghosts from elsewhere) each built the same editable grid.

## Decision

- **`StepGrid`** (`widgets/StepGrid.svelte`) draws a roll on placed rows (decision 018) with time counted in steps (`rollSpec`'s `placed.ticks: 'none'`): a cell that is on is a note from its step for its `length`, so a group's shape, opacity and colour are the roll's `marks`, and a ghost (`NoteEvent.ghost`) is faint (`marks.ghosts`).
  Beside the rows stand piano keys (`Keys` down, decision 011), the rows' names (a kit), or nothing.
- **The edits are pure** (`dsp/steps.ts`): a tap toggles (`toggleStep`: the cell holding a step cleared from its start, or a step set), a drag along the row sets the length from the cell's start to the step under the pointer (`pressStep`, `dragStep`), a pointer that slid further than 4 px without leaving its step taps nothing (`slideStep`), and on the focused grid the arrows, Home and End move a cursor, Enter or Space toggles, Delete or Backspace clears and Shift with an arrow lengthens or shortens (`stepKey`).
  Each is an intent, `StepEdit` (`set` a row's cell from a step for a length, or `clear` it), reported by `onedit`; the cells and the undo stay the app's, as an edit is a layer over a view (decision 005).
- **One focusable `application`**, as Studio's roll is, its label saying where the cursor is ("D5, step 3 of 32, on for 2 steps from step 2"): 64 × 48 buttons would be 3,072 tab stops.
- **What each app's grid needs is a prop, not a fork** (from Cell studio's piano roll and Jambot's rhythm grid): `bar` (a stronger line each bar), `rowLines` (a line under a lap's first row), `end` (the steps past what is written shaded, a dashed line at it), `share` (legato: a cell faint at its length and full for the share it sounds), `commit: 'release'` (a drag drawn as it goes and reported once, where each edit is a rewrite of the app's source), `minStep` (a grid wider than its room scrolls sideways, two fingers panning it), `touch: 'pan-y'` (a grid in a sheet leaves the page its vertical scroll), `describe` (the app's words for the cursor), and `StepCell.outline` (a cell ringed: one's own hit where the band hits too).
  `applyStep` applies an intent as an app plainly would.
- **The step heard, the cursor, the grid's lines and the groups' starts are elements** over the drawing (`groups`: a meter's beats in steps, repeated), so a step moving redraws nothing; the drawing changes only with the cells.

## Consequences

On the demo (headless Chromium at DPR 1, `tools/steps/e2e.mjs`): 64 steps × 48 rows with 1,024 cells on draws nothing again as the step heard moves, and an edit redraws in about 1 ms (the median of ten, 0.9 to 1.1 ms over three runs; the most 1.5 to 2.1 ms), within #57's 2 ms.
A block is filled as a rectangle, which roughly halved that redraw.
Jambot's "ringed where the band hits too" is an app's choice of `marks` (a dot drawn over its own square here); recording what the pads play at the step heard stays the app's, an `onedit` it calls itself.
The gestures are tested pure (`dsp/steps.test.ts`) and in Chromium (`tools/steps/e2e.mjs`), not in jsdom: cell-ui has no DOM test dependency, and a real browser holds pointer capture and focus as jsdom does not.
