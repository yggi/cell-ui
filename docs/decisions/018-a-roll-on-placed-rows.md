# 018 · A roll on placed rows: one core for keys, lanes and falling notes

**Date:** 2026-12-21 · **Status:** proposed (the owner, 2026-12-21: "go for #56 next. it shares a lot with the piano roll, maybe they can share a fundamental architecture, like surface for piano and pads", #56) · Builds on [007](007-keys-roll-and-tuner.md), [008](008-a-roll-colours-by-group.md) and [011](011-one-surface-keys-and-pads.md)

## Context

The roll laid its rows evenly by MIDI note and ran time across.
Jambot draws two rolls of its own: one falling onto its keyboard, each note over its own key (`Roll.svelte` on `KeyLayout`), and a band's roll with a shape for each part (lead chevrons, chords pills, bass blocks, drums squares in lanes of their own, `bandRoll.ts`), dimming what has played and ringing the spans a player has taken.
Keys and pads already share one surface (decision 011) that places them; a roll that knows only even rows can't stand over a keyboard whose black keys are narrower than its white.

## Decision

- **`dsp/roll.ts` is the roll's core, pure:** a row is a place, `RowPlace` (`row`, `at`, `size` as fractions of the side, `black`), so rows come from a keyboard's own places (`rowsOfKeys`, the surface's `KeyPlace`), evenly (`evenRows`) or as lanes sharing the side (`laneRows`, a drum lane beside the pitches).
  `rollLayout` joins rows, a view and a direction (`across`: time left to right; `down`: time falling, the latest at the top); `timeAt`, `noteRect` and `rollAt` (the pick, the last place winning so a black key is found over a white one) are the only geometry.
  `markPoints` draws a note's shape, `block`, `pill`, `chevron` (pointing where time goes), `square` or `dot` (`dotIn`, a hit on a step grid), and a shape under `SHAPE_MIN` (4 px) falls back to a block, filled as a rectangle.
- **The Plot carries it:** `rollSpec(…, { placed: { direction, marks } })` frames time and a side of placed rows (`ticks: 'none'`), and the renderer draws an `events` layer with `rows: 'placed'` from its `rows` source: black rows banded, marked rows lined, bar lines dashed, the notes in the group order given, each in its group's shape and alpha, the past dimmed, the ahead faint, an `outline` a ring over a halo, spans ringed and the now line on top.
  `RollMarks` holds all of it by group: what a part looks like is the app's choice, made once, never per note.
  A group's fill (`colours`) or a row's (`rowColours`) may stand over the layer's colouring, and every colour in the marks may be a CSS custom property (`var(--source-1)`): `Roll` and `StepGrid` resolve them where they stand (`web/tokens.ts`'s `resolveMarks`), since a canvas reads no CSS.
- **`Roll` takes it:** `direction="down"` falls onto `Keys` drawn under it, on the keys' own places (`places`) or evenly; `rows` lays any rows (lanes included); `marks` styles them; `NoteEvent.outline` rings a note.
  `ticks: 'none'` leaves the time side unlabelled, for a roll counted in steps or one whose time the app shows itself.
  A roll given neither stays as it was, even rows across, so no consumer moves.
- The step grid (#57) is the next view on the same rows.

## Consequences

On the demo (headless Chromium at DPR 1, the machine the other bounds are named on), a band of 108 notes in four voices redraws in about 1.4 ms a step, and 216 notes in about 1.6 ms, within the roll's budget.
A note between the rows (a key a scale leaves out) is not drawn; one beyond the pitch rows, given `marks.edges` (`EDGE`, 0.025 of the side, Jambot's), is a thin block at the edge it lies beyond, the high side the one the highest row lies towards, so a player sees which way to move the octave.
