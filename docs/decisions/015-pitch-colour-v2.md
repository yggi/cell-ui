# 015 · Pitch colour is the hub's version 2: OKLCH, hue by pitch class, lightness by octave alone

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-18: "vivid one L is good. put in") · Amends [003](003-looks.md) and [012](012-the-marks-and-controls.md)

## Context

003 coloured pitch by the hub's `pitch-colour` version 1: HSL hues pinned to the owner's names for the natural notes, saturation and lightness by octave.
Read on screen beside microcell's own wheel (`color/wheel.h` @ c4bf964), C to E looked alike pair by pair, E to F jumped, and a note's hue changed how light it looked (E4 twice as light as G♯4), so lightness could not say the octave.
The hub's version 2 (yggi/music-commons#96 @ 5d910a9) replaces both wheels with one rule, chosen by the owner from three drawn side by side.

## Decision

- `dsp/pitch-colour.ts` implements version 2 and runs its 164 vectors: a pitch is a point in OKLCH whose hue is 30° a semitone from C at 0, whose lightness is the octave alone (`pitchLight`: 0.72 from C4 to B4, 0.075 an octave, within 0.30 and 0.92), and whose chroma is the most vivid sRGB shows there (`maxChroma`, by bisection).
- `PitchColour` is `{ hue, L, C }`; `PITCH_HUES` and `pitchTone` are gone, `PITCH_RING`, `PITCH_LIGHT`, `pitchLight`, `maxChroma`, `oklchLinear` and `oklchRgb` are new; `pitchHex`, `pitchTable` and `pitchHue` keep their names.
- `--cell-ui-spectrum` is the twelve pitch classes at the fourth octave as hex stops, C to C, blended `in oklab`, held to `pitchHex` by `tools/ui.test.ts`.
- `groupHex` (008) stays HSL: a group is not a pitch, and moving it onto the ring is its own change.

## Consequences

Every pitch drawn here changes colour, and a consumer reading `s` or `l` from `pitchColour` breaks: a minor version before 1.0.
Each colour is a bisection the first time (`pitchTable` and the roll's 128 colours are computed once a mount, as before), never one a frame.
