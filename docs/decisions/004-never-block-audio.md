# 004 · Views never block audio; a slow frame degrades a picture, never the page

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "keep it safe and smart, ui should never block audio, and lag should not bring everything to a grinding halt").

## Context

Audio runs on its own thread and keeps time whatever the page does; a view runs on the main thread, beside everything else the app does.
A view can still hurt the sound: by making the audio thread wait (a message it must answer, a buffer it must fill), by piling up work while frames are late, by taking the main thread for longer than a frame so that a recorder fed through it drops blocks.
Cell studio measured what costs most (its profile skill @ c9da3f3): `$derived` values read inside frame callbacks, one DOM element a point, analyser reads and wheel draws every frame; its `src/audio/ticker.ts` answered with one frame loop, a budget and a load scale.
Quintenzirkel's rule for a record of time: never join two times with no mark between them.

## Decision

- **Audio never waits for a view.** Nothing on the audio thread posts to the main thread and waits; a view pulls the newest samples when it draws (`Tap.read`, decision 002), so a skipped frame queues nothing.
- **A recorder never goes through the main thread.** An app's capture sends its blocks from an AudioWorklet over a `MessagePort` straight to a worker that keeps them; the page gets levels and state, latest wins. (cell-universe's recorder, yggi/cell-universe#14, is the first.)
- **A reading with history catches up a bounded amount**: the harmonograph's forks and a waterfall's rows integrate at most 100 ms of audio missed by a late frame; past that they reset and draw a mark where the gap was.
- **One frame loop** for every view (lifted from Cell studio's `ticker.ts` when #6 lands): one `requestAnimationFrame`, a 6 ms budget a frame for views, jobs falling due together spread over frames, nothing while the page is hidden, nothing for a view off screen (an `IntersectionObserver`).
- **A ladder, not a cliff.** While the frame time's moving average is over 45 ms, step one rung down a second; while it is under 26 ms, one rung up:
  1. live views at half their rate;
  2. DPR 1 and fewer points;
  3. bloom and glass off (decision 003);
  4. live views held, each drawing a "held" mark.

  Recording and playback are on no rung.

- **Heavy readings off the main thread**: spectrographs, scalograms, pitch and FFTs over 8192 points run in a worker, one request in flight a view, the newest wins and a stale answer is dropped.
- **Nothing allocated a frame**: buffers reused, `$state.raw` for arrays replaced every frame, no `$derived` read inside a frame callback.
- **Renderers draw on any 2D context** (decision 002), so one can move to an `OffscreenCanvas` in a worker when a profile shows it is needed; none moves before.
- **Afterglow fades by time, not by frames** (decision 003), so a late frame shows the right amount of the past.

## Why not the others

- **A `SharedArrayBuffer` ring between audio and views**: it needs cross-origin isolation headers, which GitHub Pages, where the family's apps are served, does not send.
- **Each view its own `requestAnimationFrame`**: twelve loops with no shared budget, which Cell studio measured and removed.
- **Pushing analysis from the audio thread to the views**: a queue that grows when the page is slow, the opposite of pulling the newest.
- **Dropping frames with no ladder**: the page stays at its worst until the load goes, and every view flickers at once.

## Consequences

- Tests, with #6: a view given a 200 ms stall draws its next frame correctly with its reset mark; the ladder steps down and back up under a synthetic load (a busy loop of a set length a frame).
- Since #6 (`web/frames.test.ts`): the ladder steps one rung a second down to held under 60 ms frames, comes back up once the load goes, and holds between 26 and 45 ms; a scope given a 200 ms stall draws its afterglow at `exp(-200/τ)` (`web/render.test.ts`); the gap mark lands with the first reading that integrates (#7, #8).
- Measured on the demo (headless Chromium at DPR 2 in a cloud container, 2026-12-05, #6): Scope 0.8–1.1 ms and LevelMeter 0.6–0.8 ms a drawn frame, 1.4–1.85 ms together; a Waveform of 1 700 CSS pixels 1.8–3 ms a draw, drawn only when its view changes (the playhead is an element).
- Eight live views on the demo at DPR 2 stay under the 6 ms budget on four cores in Chromium; the numbers measured are written here when they are.
- cell-universe's recorder proves the recorder rule: a take is sample-identical to its input with the main thread blocked 2000 ms in the middle of it (yggi/cell-universe#14).
