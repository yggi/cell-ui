# 003 · Looks: tokens, the beam, afterglow and phosphor

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "also consider style/theming, including css effects like tube-style afterglow etc. especially for Harmonograph, they are essential"; on its first draft: the amendments below "as suggested, it needs eyeballs"; on the mockups: "both blooms, configurable or auto-selected by performance").

## Context

Style is part of what these views say: a harmonograph with no afterglow is a scribble, and a scope with no glow loses where the beam dwells.
The family has three ways of styling today, none shareable: Quintenzirkel duplicates its CSS palette in JavaScript (`CL` in `src/4-ink/glass.js` @ 5166260) and lights its glass by `--lamp`; Jambot's waterfall hard-codes its ramp (`apps/web/src/tune/waterfall.ts` @ cd60e46); Cell studio reads `getComputedStyle` once a piece (`src/ui/SocketNode.svelte` @ c9da3f3).
Quintenzirkel's tube is the best in the family: a beam drawn as three passes with a hot core (`src/4-ink/tube.js`), a phosphor faded each frame (`harmonograph.js`), a glass with a lamp's sheen and a vignette (`src/styles/glass.css`).
Decision 002 splits history from its appearance: a layer's memory says what is remembered and for how long; a look says how it appears.

## Decision

**A look is a set of `--cell-ui-*` tokens and a beam model**, chosen by name on a view (decision 002's `look`), its tokens overridable by CSS like any custom property.
The token names are listed once, in `src/web/tokens.ts`; the canvas bridge, the docs' table and the demo read that list, so they cannot drift apart.

**Three layers a view:**

1. **The trace canvas**: the marks, drawn with the look's beam model.
2. **The memory buffer**: what a layer's `decay`, `hold` or `trail` keeps (decision 002), kept apart from the trace.
3. **CSS layers**, on the compositor: the graticule (SVG), the glass (a sheen lit from `var(--cell-ui-lamp)`, a vignette), the bezel, and the bloom when it is CSS's (below).

**The beam model**, what makes a tube read as a tube:

- **Brightness by dwell**: a segment's alpha falls as its length per unit time grows, as a real beam is brightest where it moves slowest; a harmonograph's turning points glow and its fast strokes fade.
  A figure's fresh segments are sorted into 8 buckets by the log of their length and each bucket drawn as one path, so a figure costs 8 strokes a pass whatever its points (`figure` in `web/render.ts`, #8).
  In its memory a segment's light is its time (1500 a second of beam, shared by the frame's segments), spread over the root of its length, so a fast stroke dims without vanishing (`dsp/phosphor.ts`).
- **A hot core**: a near-white core inside the beam's colour, three passes of one path (Quintenzirkel's `beam`: 3.4w at α .09, 1.9w at α .20, w at α 1; its `spark` for a spot).
- **Afterglow**: a layer's `decay` memory keeps `exp(-dt/τ)` of what it drew, so a late frame fades by the time that passed and lag never smears or freezes a figure; a look gives τ's default (`--cell-ui-decay`, ms) and a layer may set its own.
- **Two-component phosphor** (the `p7` look): a short bright flash in one colour and a long tail in another, two buffers with two time constants (a blue-white flash of 60 ms over a yellow-green tail of 1.6 s); it fits the budget (below), so it is kept.
- **No residue**: fading an 8-bit canvas by alpha stalls short of zero and leaves ghosts; figures (harmonograph, Lissajous) keep their memory in a `Float32Array` at the box's CSS size, up to 512 × 512, scaled up to the device's pixels.
  A pixel holds at most 4 and goes dark below 1/512, so 10 τ always darkens it (4·e⁻¹⁰ is under the cut); its light is written as alpha, so a dark pixel is transparent and the face shows, exactly.
  Only rows that hold light, or held it at the last frame, are faded, coloured and uploaded.
- **A trace's afterglow is its traces kept** (`web/render.ts`, #6): a scope's `decay` keeps as many past traces as stay above 2 % (3.9 τ at the frame rate, at most 24, 8 from the ladder's second rung) and draws each at `exp(-age/τ)`; exact at any DPR, with no buffer and no residue, since a trace below 2 % is not drawn.

**Bloom: both, chosen on a view or by measurement**: `bloom: 'auto' | 'stroke' | 'css' | 'none'`, `auto` the default.
`stroke` is the multi-pass stroke (Quintenzirkel's: no second canvas, its cost on the main thread); `css` a CSS blur over a second canvas (`filter: blur(var(--cell-ui-bloom))`, `mix-blend-mode: screen`: one `drawImage` a frame, then the GPU's).
`auto` draws 30 frames each way when a live view mounts and keeps the one with the lower main-thread time a frame; on the ladder's third rung bloom is off whichever was chosen.
`css` is the compositor's `drop-shadow` round the canvas in the beam's colour rather than a blur over a second canvas: copying the canvas a frame cost 3.5 ms of main thread on the harmonograph in headless Chromium, the filter costs none of it (#8).
Measuring again when the ladder steps is left until a device shows `auto` choosing wrong.
A look without glow (`flat`, `ink`) has none.

**Ramps are perceptual**: an image's ramp is its five `--cell-ui-ramp-*` stops interpolated in OKLab, not RGB, so equal steps of level look like equal steps of light; the default stops are a magma-like ramp (black, deep blue, magenta, orange, pale yellow), close to Cell studio's `TIME.ramp` and readable with the common colour-vision deficiencies.

**Pitch is coloured by pitch, by default** (the owner, 2026-12-05: "use chromatic pitch gradient/colors/bands hue-ramp by default"): a layer's `colour: 'pitch' | 'ramp' | 'beam'`, `pitch` wherever an axis or a z is frequency or interval, `ramp` for an image whose only quantity is level, `beam` the look's own trace.
The colours are the hub's [`pitch-colour`](https://github.com/yggi/music-commons/tree/main/contracts/pitch-colour) contract, version 1, in `dsp/pitch-colour.ts`, run against a copy of its vectors: C red, D orange, E yellow, F green, G light blue, A violet, B pink, linear between; C4 to B4 at full saturation, each octave above lighter, each below darker.
Notes take its stepped form (a roll's notes, chroma bars, the fifths' segments); continuous frequency its smooth form (a spectrum's bands and area, the spiral's dots).
A spectrograph's and a waterfall's rows are coloured by their frequency with level as lightness, from the face at silence through the pitch's colour to near white at full scale, through a table of every band at 256 levels computed once a mount (`toneTable`, from `pitchTable`), never a conversion a band a frame.
A spectrum's area and line are painted by one gradient along its frequency axis, a linear one on a cartesian frame and a conic one round a wheel, made once a size.
The family's projects colour pitch the same way because the hub holds the rule, cells' `positionHue` among them (yggi/cells#1051).

**Tokens**, dark defaults, an app mapping its own (cell-universe: `--cell-ui-beam: var(--accent)`):

| Token                                                     | Is                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| `--cell-ui-face`, `--cell-ui-grid`, `--cell-ui-ink`       | the screen, its graticule, its labels                          |
| `--cell-ui-beam`, `--cell-ui-beam-core`                   | the trace and its hot core                                     |
| `--cell-ui-afterglow`, `--cell-ui-decay`                  | the remembered trace's colour and τ's default (ms)             |
| `--cell-ui-bloom`                                         | the CSS bloom's radius (px)                                    |
| `--cell-ui-glass`, `--cell-ui-lamp`                       | the glass's sheen and where its light comes from               |
| `--cell-ui-hot`, `--cell-ui-warn`                         | clipping and over a trigger                                    |
| `--cell-ui-ramp-0` … `--cell-ui-ramp-4`                   | an image's ramp, interpolated in OKLab                         |
| `--cell-ui-shade`, `--cell-ui-handle`, `--cell-ui-marker` | an edit layer's shading, its edges, its markers (decision 005) |

**Looks**, named:

| Look       | Is                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `flat`     | a chart: no bloom, no glass; memory drawn as plain lines and fading colour                       |
| `amber`    | Quintenzirkel's brass tube: hot core, bloom, glass and lamp                                      |
| `phosphor` | a P31 green tube                                                                                 |
| `p7`       | a radar's two-component phosphor: a blue-white flash, a long yellow-green tail (if measured fit) |
| `ink`      | the light theme: a dark trace on paper, the afterglow fading ink, `multiply` instead of `screen` |

The same memory reads in each look's own way: a `hold` is a thin line in `flat`, a lit ember in `amber`; a `decay` is fading colour in `flat`, phosphor in `phosphor`, fading ink in `ink`.

**Tokens are read once a mount** and again when `prefers-color-scheme` or a `data-theme` changes, never a frame.
`prefers-reduced-motion` keeps the afterglow (it is the picture) and stops flicker and breathing.

**It needs eyeballs**: a look is accepted by looking, not by its numbers alone; each look and each bloom is put on the demo beside the others, on the same signals, and the owner picks.

## Why not the others

- **`--ui-*`**: a general word that other libraries use; an app's own `--ui-` would collide.
- **A typed look object as a prop**: easy to check, but it neither cascades nor follows the theme; the tokens' names are typed instead.
- **Canvas filters (`ctx.filter = 'blur()'`) for the bloom**: a blur on the main thread every frame.
- **One bloom for every device**: the stroke costs the main thread, the blur the GPU, and which is cheaper differs between a desktop and the tablet; measuring on the device decides it there.
- **Effects as a CSS overlay only**: CSS cannot know where the beam dwelt or what it drew a moment ago; dwell and afterglow belong to the drawing.
- **A segment a stroke**: hundreds of strokes a frame where 8 buckets do.
- **Ramps in RGB**: what the family has; uneven steps of light, and the middle of a blend muddy.
- **Each app its own looks**: the tube Quintenzirkel tuned would be tuned again by each.

## Consequences

- The looks' tokens are in `web/tokens.ts`, `p7`'s flash its `flash` (ms).
- A 400 × 400 harmonograph at DPR 2 draws its memory, beam and bloom in 0.83–1.33 ms a frame on average, in headless Chromium on the demo (`tools/figures/bench.mjs`, every frame over 3 s, two runs, 2026-12-06): `amber` 0.87–0.89 with `stroke` and 0.92–0.96 with `css`, `phosphor` 0.83–0.90 and 1.02–1.07, `p7` 1.13–1.14 and 1.24–1.33. The 95th percentile is 1.2–1.5 ms, and 1.7–2.1 for `p7`, its second memory. `auto` settled on `css` in both runs. A tablet's numbers are still to be measured.
- The mockups (2026-12-05) put a tube look at about 3.5 ms a frame with the float buffer; the memory at CSS size, only its lit rows touched, brought it under the 1.5 ms bound above.
- A still ratio (3:2 at 0 cents) leaves no residue after 10 τ: every pixel of its memory 0 and transparent, so the face's value (`dsp/phosphor.test.ts`).
- Quintenzirkel's tube is the reference for `amber`; its numbers are lifted with their origin named.
