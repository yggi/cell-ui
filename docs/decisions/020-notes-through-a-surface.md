# 020 · Notes through a surface: in falling onto it, out falling from it

**Date:** 2026-12-21 · **Status:** proposed (the owner, 2026-12-21: "incoming notes falling onto their keys can also be/have outgoing notes falling out of the keys … the surface does not have to be a piano/pads. it could also be a processor", #63) · Builds on [011](011-one-surface-keys-and-pads.md) and [018](018-a-roll-on-placed-rows.md)

## Context

A falling roll (decision 018) shows notes coming onto keys.
A live-played control, a learner's piano and a processor also need what leaves: what was played, or what a processor made of what came in.
cell-universe's processors take notes in and give notes out, their parameters as data (its decisions 183 and 185), so a processor's face stands where the keys would.

## Decision

- **`Through`** cuts one time axis with a surface at the time heard.
  The in side (`incoming`) falls onto the surface; the out side (`outgoing`) falls on out of it.
  Falling (`down`): in above the surface, out below it. Across: out, then the surface, then in, left to right.
  Each side is a roll on placed rows (decision 018), so no geometry is new.
- **Either side alone, or both** (`sides`, by default those given notes).
  With `carry`, the in side runs on through the surface as ghosts under the out side, so what was played is read against what was asked.
- **In and out may lie on different places** (`places`, `outPlaces`): a processor's chords in on two octaves, its arpeggios out on four.
- **The surface is the app's** (`surface`): a processor's face with its parameter controls, pads, anything.
  By default it is `Keys` on the in places, or a keyboard each for in and out when they differ.
  The keys are played where `onnote` is given and are only a readout otherwise. They are lit by the in side's notes at the time heard (`shown`, to be read) and the out side's (`sounding`).
- The choices are pure (`widgets/through.ts`): `sidesOf`, `outSide`, `soundingAt`, and `playedBy` (an out side filled as it is played).
- The name is cell-universe's: a part's notes go `through` a processor (its decision 166). The hub's glossary was not read when this was written, so the word is checked against it before it is tagged.

## Consequences

Edge marks (decision 018) are on by default on both sides, so a note off the keys shows which way it lies.
A processor run here is the app's: `Through` draws what went in and what came out, never runs it (a view knows no app).
Pads don't place rows yet, so a pad surface gets the app's own rows.
