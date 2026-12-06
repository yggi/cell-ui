# 006 · The scalogram is a multirate Morlet bank

**Date:** 2026-12-06 · **Status:** proposed (yggi/cell-ui#9: "a Morlet continuous wavelet transform by FFT … or a constant-Q bank if it measures faster at the same picture. Choose it and name it.")

## Context

A scalogram is a take's magnitude over time and scale: where a spectrogram's one window smears a low note in time and blurs a high one less than it could, a wavelet is as many cycles long at every frequency.
No view in the family draws one over audio; cells' wavelets (`src/engine/time/wavelet.ts` @ 62fee57) read event signals, not samples.
The bound (#9): a 30 s mono take at 48 kHz, 20 Hz to 20 kHz, in under 4 s in the worker, and a chirp's ridge within one scale of its frequency at every column.

## Decision

**A Morlet wavelet on each of the spectrogram's bands, evaluated directly at each column on a pyramid of the take halved an octave at a time** (`dsp/cwt.ts`).

- **The bands are the spectrogram's**: 12 an octave from 20 Hz to 20 kHz, its columns and its bytes, so the worker, the renderer, the zoomed span and a view's `colour` treat a scalogram as a spectrogram with another reading (`cwt`, decision 002's table).
- **The wavelet is 20 cycles wide**: its σ is 20 / (2π f) in time and f / 20 in frequency, so a band is a semitone either side at half height and notes a whole tone apart resolve (two semitones off a sine reads at least 12 dB lower); its time σ is 160 ms at 20 Hz and 3.2 ms at 1 kHz. `cycles` changes it.
- **The pyramid**: each level is the one above it through a 63-tap Blackman-windowed half-band filter (passing to 0.2 of the rate, stopping from 0.3 at −74 dB) and halved; a band reads the deepest level where it is at most 0.2 of the rate, so 5 to 10 samples a period, and no kernel is longer than about 200 taps whatever the frequency.
- **A sine of amplitude 1 at a band's centre reads 0 dBFS there**, as the spectrogram's bands do.
- **It fills as samples arrive**, as the spectrogram does: a level's sample waits for the 63 above it, a column for what every level's longest wavelet reaches.

## Why not the others

- **A CWT by FFT**: one transform of the whole take and one inverse a scale; a 30 s take pads to 2²¹ points, whose transform took 580 ms in Node, so 121 of them is about 70 s; halving the take an octave at a time would still leave about 25, about 14 s, and nothing ready until the end.
- **Each wavelet at the take's own rate**: the same picture without the pyramid, but a 20 Hz wavelet is 46 000 taps long there; the pyramid is what makes it cheap.
- **A bank of its own bands** (24 an octave, or scales by period): the views and the worker would need a second grid; the spectrogram's bands keep one.

## Consequences

- A 30 s take's scalogram (4091 columns of 120 bands) is ready in 0.66–0.79 s in the worker, alone, three loads in headless Chromium (`tools/scalogram/bench.mjs`, 2026-12-06); its spectrogram in 1.46–1.60 s on the same page; the transform itself 285–376 ms on the page and 246 ms in Node.
- A chirp from 20 Hz to 20 kHz over 30 s keeps its ridge within one band at every column (`dsp/cwt.test.ts`).
- Against each wavelet at the take's own rate, the picture differs by at most 0.76 dB above −40 dBFS; below it, in the skirts of the sines and the noise, up to 4.2 dB from −60 to −40, and up to 9 dB at the first column, where the filters' ringing before sample 0 is not kept.
- `Scalogram` is a preset of `Spectrograph` with `transform="wavelet"`, and shares its `view` with `Waveform` and `Spectrograph`.
- A live column reading (#9's later step, `memory: scroll` at 15 fps) is left until a view wants it.
