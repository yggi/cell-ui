// What an app has read itself, handed to a Plot in place of a tap (yggi/cell-ui#55): Jambot's tuner reads its own
// bands in its own worker, Cell studio's player reports a spectrum and a cell's values; the Plot draws them as they
// come and reads nothing again while the count stands still.

import type { DbSpectrum } from '../dsp/bands';

/** The newest reading and a count that moves with each one: a frame draws a new row or curve only when it has moved. */
export interface Supply<T> {
  readonly count: number;
  readonly latest: T | null;
  /** Moves when the supply starts over: a scrolled image is cleared with it. */
  readonly cleared?: number;
}

/** A value over time, in the frame's own units: `t` and `v` alike long, a NaN in `v` a gap (a rest). */
export interface TraceReading {
  readonly t: ArrayLike<number>;
  readonly v: ArrayLike<number>;
}

export type SpectrumSupply = Supply<DbSpectrum>;
export type TraceSupply = Supply<TraceReading>;

/** A supply an app pushes to: `push` a new reading, `clear` to start over (a scrolled image is cleared with it). */
export class Supplier<T> implements Supply<T> {
  count = 0;
  latest: T | null = null;
  /** How many times it was cleared: a view starts over when this moves. */
  cleared = 0;

  push(reading: T): void {
    this.latest = reading;
    this.count++;
  }

  clear(): void {
    this.latest = null;
    this.cleared++;
  }
}
