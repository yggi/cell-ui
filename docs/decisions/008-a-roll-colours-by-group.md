# 008 · A roll colours its notes by group

**Date:** 2026-12-12 · **Status:** proposed (yggi/cell-universe#235 item 2: "the piano roll tells the notes apart by instrument")

## Context

The roll coloured a note by its pitch (the hub's `pitch-colour`) or in the look's beam (decision 007).
An app showing a score of several parts (cell-universe's score page, Cell studio's voices) could not tell them apart on it: by pitch, two parts on the same notes are the same colour.

## Decision

- A note may carry a `group`, a whole number from 0: the app's part, voice or track; the roll knows no more of it.
- `colour: 'group'` draws each note in its group's colour, and a note with no group in the beam.
- A group's colour is `groupHex(group)` (`dsp/pitch-colour.ts`): a hue the golden angle (137.5°) on from the last, from a blue at 210°, at 70 % saturation and 62 % lightness, so the first eight are at least 30° apart, all equally bright, and a group's colour never depends on how many there are.
- `groupHex` is exported so an app draws its legend (a part's name beside its swatch) in the colours the roll draws.

## Consequences

Velocity stays brightness under every colouring.
A group's colour is computed, not a token: like the pitch colours, it is the same in every look, and a look's beam still marks notes of no group.
