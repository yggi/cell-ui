# 003 · Looks: tokens, the beam, afterglow and phosphor

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "also consider style/theming, including css effects like tube-style afterglow etc. especially for Harmonograph, they are essential").

## Context

Style is part of what these views say: a harmonograph with no afterglow is a scribble, and a scope with no glow loses where the beam dwells.
The family has three ways of styling today, none shareable: Quintenzirkel duplicates its CSS palette in JavaScript (`CL` in `src/4-ink/glass.js` @ 5166260) and lights its glass by `--lamp`; Jambot's waterfall hard-codes its ramp (`apps/web/src/tune/waterfall.ts` @ cd60e46); Cell studio reads `getComputedStyle` once a piece (`src/ui/SocketNode.svelte` @ c9da3f3).
Quintenzirkel's tube is the best in the family: a beam drawn as three passes with a hot core (`src/4-ink/tube.js`), a phosphor faded each frame (`harmonograph.js`), a glass with a lamp's sheen and a vignette (`src/styles/glass.css`).

## Decision

**A look is a set of `--ui-*` tokens and a beam model**, chosen by name on a view (decision 002's `look`), its tokens overridable by CSS like any custom property.

**Three layers a view**, the costly ones on the compositor rather than the main thread:

1. **The trace canvas**: the mark, drawn with the look's beam model.
2. **The memory buffer**: the afterglow, kept apart from the trace (below).
3. **CSS layers**: the graticule (SVG), the bloom (a second canvas shown with `filter: blur(var(--ui-bloom))` and `mix-blend-mode: screen`, one `drawImage` a frame), the glass (a sheen lit from `var(--ui-lamp)`, a vignette), the bezel.

**The beam model**, what makes a tube read as a tube:

- **Brightness by dwell**: a segment's alpha falls as its length per unit time grows, as a real beam is brightest where it moves slowest; a harmonograph's turning points glow and its fast strokes fade.
- **A hot core**: a near-white core inside the beam's colour, three passes of one path (Quintenzirkel's `beam`: 3.4w at α .09, 1.9w at α .20, w at α 1; its `spark` for a spot).
- **Afterglow by a time constant**: what was drawn keeps `exp(-dt/τ)` of itself a frame, τ in ms from `--ui-persist`; a late frame fades by the time that passed, so lag never smears or freezes a figure.
- **Two-component phosphor** (the `p7` look): a short bright flash in one colour and a long tail in another, two buffers with two time constants.
- **No residue**: fading an 8-bit canvas by alpha never reaches zero and leaves ghosts; figures up to 512 × 512 (scope, harmonograph, Lissajous) keep their memory in a `Float32Array` and blit it, larger images fade with a floor that clears the last steps; the demo measures both and the choice is named here when it is made.

**Tokens**, dark defaults, an app mapping its own (cell-universe: `--ui-beam: var(--accent)`):

| Token                                | Is                                                   |
| ------------------------------------ | ---------------------------------------------------- |
| `--ui-face`, `--ui-grid`, `--ui-ink` | the screen, its graticule, its labels                |
| `--ui-beam`, `--ui-beam-core`        | the trace and its hot core                           |
| `--ui-afterglow`, `--ui-persist`     | the tail's colour and its time constant (ms)         |
| `--ui-bloom`                         | the bloom's radius (px)                              |
| `--ui-glass`, `--ui-lamp`            | the glass's sheen and where its light comes from     |
| `--ui-hot`, `--ui-warn`              | clipping and over a threshold                        |
| `--ui-ramp-0` … `--ui-ramp-4`        | an image's ramp (waterfall, spectrograph, scalogram) |

**Looks**, named:

| Look       | Is                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `flat`     | a chart: no bloom, no glass, memory only where the view asks for it                              |
| `amber`    | Quintenzirkel's brass tube: hot core, bloom, glass and lamp                                      |
| `phosphor` | a P31 green tube                                                                                 |
| `p7`       | a radar's two-component phosphor: a blue-white flash, a long yellow-green tail                   |
| `ink`      | the light theme: a dark trace on paper, the afterglow fading ink, `multiply` instead of `screen` |

**Tokens are read once a mount** and again when `prefers-color-scheme` or a `data-theme` changes, never a frame.
`prefers-reduced-motion` keeps the afterglow (it is the picture) and stops flicker and breathing.

## Why not the others

- **Canvas filters (`ctx.filter = 'blur()'`) for the bloom**: a blur on the main thread every frame, where a CSS filter on a second canvas is the compositor's.
- **Effects as a CSS overlay only**: CSS cannot know where the beam dwelt or what it drew a moment ago; dwell and afterglow belong to the drawing.
- **Each app its own looks**: the tube Quintenzirkel tuned would be tuned again by each.

## Consequences

- Bloom and glass cost under 0.5 ms of main thread a frame each at 400 × 400 and DPR 2 in Chromium, measured on the demo; the numbers measured are written here when the looks land (#6, #8).
- A still ratio (3:2 at 0 cents) on the harmonograph leaves no visible residue after 10 τ: every pixel back to the face's value.
- Quintenzirkel's tube is the reference for `amber`; its numbers are lifted with their origin named.
