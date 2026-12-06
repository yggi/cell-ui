# 007 · Keys, the roll and the tuner

**Date:** 2026-12-06 · **Status:** proposed (yggi/cell-ui#10, #11, #12: "Choose the prop names and name them.")

## Context

Three views each app had its own of: piano keys (Cell studio's `PianoKeys.svelte` and `RollKeys.svelte` @ c9da3f3, Jambot's `Keyboard.svelte` @ cd60e46), a piano roll (Jambot's, Cell studio's, cell-universe's `ScoreView.svelte`) and Jambot's tuner (`tune/tuner.svelte.ts` @ cd60e46).
The bounds: one keys component for a keyboard and a roll's keys, 44 px touch targets on a coarse pointer (#10); 10,000 notes panned and zoomed at 30 fps on the demo (#11); a sine read within 1 cent from 27.5 Hz to 4186 Hz, under 1 ms of the main thread a look (#12).

## Decision

**Keys are placed by the app and drawn here; the roll is a Plot of events beside them; the tuner is a value on a cents axis, its pitch read in the analysis worker.**

- **`Keys`** takes `keys` (each a `KeyPlace`: `note`, `black`, `at`, `size` as fractions of the strip, an optional `label` and `first`), `direction` (`across` or `down`), `held` (lit from elsewhere, as MIDI in), `marked` (a scale), `velocity` (`'along'`, from where a key is struck, or a number), `onpress(note, velocity)`, `onrelease(note)`, `name` and `colourOf` (the hub's pitch colour by default).
  Where the keys lie is webmidi's `keyboardLayout`, mapped by `keysAcross`, or equal rows by `keysDown(chromaticRows(low, high))` for a roll: cell-ui gains no dependency, and a device's own layout comes from its driver.
  A finger each holds its key (`Fingers`, lifted from Cell studio), so chords play on a phone; a key held here is ringed; the keys are one tab stop, the arrows rove, Enter or Space plays.
  Their colours are `--cell-ui-key-*` tokens (`KEY_TOKENS`), not a look's: keys are a surface, not a trace.
- **`Roll`** is `rollSpec`: x time, y MIDI with a row a semitone, a layer of the reading `events` from a `NoteIndex` (`dsp/notes.ts`: sorted by start, the longest note kept, so a view's notes are a binary search away), velocity as brightness, coloured by pitch, the black keys' rows shaded.
  The view and the rows are bindable (the wheel zooms time, Shift and the wheel or the arrows move the rows); a tap calls `onpick` with the note under it, a key `onpress`; editing is the app's, through those callbacks and an `overlay` (decision 005).
  It draws with `live={false}`, so it redraws only when the view or the notes change; the playhead is an element.
- **`Tuner`** reads `LOOK_SAMPLES` (16384) of a tap every `LOOK_MS` (50), posts them to the analysis worker (`Analysis.pitch`, decision 004), which runs `lookPitch`: McLeod's over the adaptive frame (`estimateAdaptive`, 25 to 4500 Hz, clarity 0.8); `Held` keeps a pitch through `HOLD_LOOKS` (6) silent looks; `tuningOf` reads it against `a4` as the nearest note or a `target`.
  The needle is `tunerSpec`: the reading `cents` takes a value, the band in tune (`IN_TUNE_CENTS`, 3) shaded, the needle the beam's core in it and the warning colour out of it.
  A look is skipped while the last is out, so a slow worker drops looks, never queues them.
- Note names are `name`, a function the app gives; the default, `noteName`, spells sharps with C4 = 60 and knows no key.

## Why not the others

- **webmidi as a dependency**: a runtime dependency for one function; the layout as a prop costs an app one line and lets any device's layout through.
- **The roll as its own SVG or canvas** (Cell studio's, cell-universe's): it would need its own axes, zoom and looks; as a Plot it shares them with the spectrograph, whose y is the same pitch axis.
- **Decision 002's `pitch → needle (hold)` in the renderer**: a reading off a tap would run McLeod's on the page each frame; the worker's answer arrives when it arrives, so the hold is the widget's and the renderer draws a value.
- **Jambot's `Gauge.svelte`** for the needle: the Plot already draws a needle, ticks and a band, in any look.

## Consequences

- On the demo in headless Chromium (`tools/keys/e2e.mjs`, 2026-12-06): white keys at least 44 CSS px on a phone; 10,000 notes at 60 fps while panned and zoomed every frame, 1.2–1.5 ms a draw; a sine read within 0.7 cents from A0 to C8 and off by −30 to +20 cents; a look 0.72–0.78 ms of the page on average, the sine computed in the page included.
- `lookPitch` within 1 cent from A0 to C8 at 44.1 and 48 kHz, the worst 0.63 cents (`dsp/tuning.test.ts`).
- Jambot's harmonic bars are not lifted: a follow-up.
- Jambot, Cell studio and cell-universe adopt these on #14.
