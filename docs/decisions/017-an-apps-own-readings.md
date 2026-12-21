# 017 · An app's own readings: a supply the Plot draws as it comes

**Date:** 2026-12-20 · **Status:** proposed (the owner, 2026-12-20: "separate issues 1-3 … then start with 1", #55) · Builds on [002](002-the-plot.md) and [004](004-never-block-audio.md)

## Context

Every live preset read a `Tap` and analysed it here.
Jambot's tuner analyses its own sound in its own worker (harmonics and fingerprints beside its 175 bands, 27.5 to 4186.01 Hz at 24 an octave, a look every 50 ms), and Cell studio's player reports its own spectrum (an analyser node's 8192 bins) and a cell's values; both drew them with views of their own.
A tap on either would analyse the same sound a second time, on other bands.

## Decision

- A **supply** (`web/supply.ts`) is what an app has read itself: its newest reading (`latest`, or none) and a `count` that moves with each, with `cleared` moving when it starts over; `Supplier` is one an app pushes to. The word is new in the family (nothing else says it), so it needed no entry in the hub's glossary.
- `spectrum` and `spectra` take a supply where they took a tap: a spectrum in dB (`DbSpectrum`), its bins a width apart (`binHz`) or its bands a ratio apart (`lowHz`, `perOctave`), laid on the layer's bands by `dsp/bands.ts`'s `dbBandsInto`, again only when the count has moved. A waterfall scrolls a row for each reading, none while the count stands, and starts over when cleared.
- `trace` is a value over time a supply brings (`t` and `v` in the frame's units, a NaN a gap), a line or, with `steps`, held between points.
- `Spectrum` and `Waterfall` take `supply` beside `tap`, and both take `lowHz` and `highHz`, so a view lines up with another an app draws beside it.

## Consequences

On the demo (headless Chromium, the machine the other bounds are named on), a tuner's bands draw as a spectrum in about 0.5 ms a frame and as a waterfall's rows in about 0.1 ms, a player's 8192 bins in about 0.3 ms and a trace in about 0.25 ms, against 2.2 ms and 1.1 ms for the same views on a tap: the analysis is the app's, and nothing is read twice.
A supplied spectrum has no pitch needle (the `pitch` reading takes a tap); an app that knows its pitch draws its own needle in `Spectrum`'s or `Waterfall`'s `overlay`, placed by the view's geometry (`fraction` of its x axis), as the tuner's `cents` already is a value.
