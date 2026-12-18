# 011 · One surface: the keys and the pads are layouts of it, coloured by pitch-colour v1

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-18: "one pitch coloring. one unified keyboard that satisfies the needs of all and combines their best features. foundation is one general surface control, see the latest universe pr") · Amends [007](007-keys-roll-and-tuner.md); builds on [009](009-the-ui-layer.md)

## Context

The family had three keyboards: cell-ui's `Keys` (#10: across or down a roll, marked keys, one tab stop, a ring round a key held here), cell-universe's `Keyboard` (its decision 178: a span that fits its width, an octave switcher, a finger sliding from key to key, what is shown kept apart from what sounds) and webmidi's panel `Keys` (a fixed span filling its cell, a black key's velocity on its own length).
There were two sets of pads as well, cell-universe's (its decision 179) and webmidi's, and two ways of colouring pitch: the hub's pitch-colour v1 here, and in cell-universe the same twelve hues at a single lightness.
cell-universe's decision 179 had already found one core under its keys and pads: regions found under each finger by the point it is at.

## Decision

1. **The surface's core is the ui layer's** (`src/ui/surface.ts`, `Touches`), lifted from cell-universe. Its regions are the elements that carry `data-note`, hit-tested under each finger, so a layout's geometry lives in its CSS alone. Each finger is a pointer (16 at most), and a finger sliding off a region onto another lets the one go and strikes the other. A finger that went down between regions, or left all of them, plays once it is back on one. Two fingers on one region sound it until the last lifts. A strike is louder further along a region (down it, or rightwards where the region says `data-along="x"`), or every strike takes one fixed velocity. Space or Enter strikes the focused region, and losing focus, or the window losing it, lets go. It says `onnote({ note, velocity, on })` (`Struck`) and plays nothing.
2. **`Keys` is one keyboard for every app**, built on that core. It either places a span itself (`low`, `high`, keyboardLayout lifted here), or takes `keys` the app places (a roll's rows down). A placed span shrinks to whole octaves before a white key is under 28 px (44 on touch); `fit` off keeps the span as given. Where even one octave is too wide, the keys scroll rather than shrink. An octave switcher (`switcher`, `bind:shift`) moves the span. `shown` notes are lit faintly to be read; `sounding` notes and the keys held here are lit full; a key held here is ringed in `tint`; a `marked` key is dotted. It has one tab stop, and the arrows move along the keys.
3. **`Pads` is the same surface as a grid**: 1 to 64 pads, `columns` to a row (4 where unsaid, fewer for fewer pads, 8 past 16). A pad's face is its label, else its note's number. It takes `shown`, `sounding`, `velocity` (along or fixed), `onnote`, and a `tint` it is lit in; each pad is `--cell-ui-unit` square, 8 px apart, as webmidi's panels size their controls.
4. **One pitch colouring, the hub's pitch-colour v1** (`dsp/pitch-colour.ts`): a key is lit in its pitch's colour, the hue by pitch class and the tone by octave. cell-universe's single-tone table goes when it moves to this tag.
5. **The old names go**: `Keys`'s `held`, `onpress` and `onrelease` become `sounding` and `onnote`, as do `Roll`'s, which also passes `shown` to its keys. `Fingers` is replaced by `Touches`.

## Why

- **One way to play by hand**: fingers do the same on keys and on pads, and the next layouts (a strip, a device's grid) need only their geometry.
- **Found by the point, not by sums**: a black key over a white is right by its stacking, and its velocity is measured on its own length with no constant to keep in step.
- **Show and sound are different**: a score lit on the keys says where to go; a note sounding says what is heard.

## Consequences

- The core is plain TypeScript (`ui/surface.ts`), its notes held told by a callback and mirrored by each component in its own state: a rune module (`.svelte.ts`) shipped as source broke a consumer's Vite dependency optimizer on its TypeScript, so the package ships none (`tools/exports.test.ts`).

- A breaking change for anyone pinned to `Keys`, `Roll`'s keys or `Fingers` at v0.8.0 or before; no consumer used them for play yet.
- cell-universe replaces its `Keyboard`, `Pads`, `keyboard.ts` and `surface.svelte.ts` with these, and webmidi rebuilds its panels' keys and pads on them.
- An XY or ribbon layout, which gives a position as well as a note, waits for a consumer that takes one.
- `tools/keys/e2e.mjs` checks three fingers in a chord, a slide across three keys, two fingers on one key, shown and sounding apart, the switcher, the pads struck and slid, and a white key at least 44 px on a phone.
