// The tuner's reading (yggi/cell-ui#12), from yggi/jambot apps/web/src/tune/tuner.svelte.ts @ cd60e46: a pitch heard
// read against a reference A4 as the nearest note and how far from it, or against a target note however far; held
// for a few looks of silence so it doesn't flicker between the notes of a phrase. Pure: the looks are the widget's.

import { estimateAdaptive } from './pitch';

/** How often a tuner looks, ms (Jambot's). */
export const LOOK_MS = 50;
/** How many looks without a pitch a reading stays (Jambot's). */
export const HOLD_LOOKS = 6;
/** Within this many cents a note is in tune (Jambot's). */
export const IN_TUNE_CENTS = 3;
/** The most samples a look reads: the adaptive frame's longest. */
export const LOOK_SAMPLES = 16384;

export interface Tuning {
  /** The note read against, MIDI. */
  readonly midi: number;
  /** How far the sound is from it, sharp positive: −50 to 50 against the nearest. */
  readonly cents: number;
  readonly hz: number;
  /** The note's own frequency at the reference. */
  readonly noteHz: number;
}

/** A look's pitch: McLeod's over a frame as long as the pitch needs (`estimateAdaptive`), A0 to past C8. */
export const lookPitch = (data: ArrayLike<number>, rate: number): { hz: number; clarity: number } | undefined => {
  const p = estimateAdaptive(data, rate, { minHz: 25, maxHz: 4500, minClarity: 0.8 }).pitch;
  return p && { hz: p.hz, clarity: p.clarity };
};

/** A pitch read against A4 = `a4` Hz: the nearest note, or `target` where one is given. */
export function tuningOf(hz: number, a4 = 440, target: number | null = null): Tuning {
  const exact = 69 + 12 * Math.log2(hz / a4);
  const midi = target ?? Math.round(exact);
  const noteHz = a4 * 2 ** ((midi - 69) / 12);
  return { midi, cents: 1200 * Math.log2(hz / noteHz), hz, noteHz };
}

/** The pitch last heard, kept through `hold` looks of silence. */
export class Held {
  private quiet = 0;
  heard: { hz: number; clarity: number } | null = null;
  constructor(private readonly hold = HOLD_LOOKS) {}

  /** A look's pitch, or none: what is heard now. */
  look(pitch: { hz: number; clarity: number } | undefined): { hz: number; clarity: number } | null {
    if (pitch) ((this.heard = pitch), (this.quiet = 0));
    else if (++this.quiet > this.hold) this.heard = null;
    return this.heard;
  }
}
