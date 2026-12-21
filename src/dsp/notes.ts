// A piano roll's notes (yggi/cell-ui#11, decision 002's `events` reading): an index sorted by start, so a frame finds
// the notes in its view by a binary search rather than a pass over all of them, and a pointer finds the note under it.
// Pure.

/**
 * A note: from `start` to `end` seconds at `pitch` (MIDI, C4 60), `velocity` 0 to 1 (1 where absent), and the `group`
 * it is of (an app's part, voice or track, 0, 1, 2 …), which a roll coloured by group draws it in (decision 008).
 */
export interface NoteEvent {
  readonly start: number;
  readonly end: number;
  readonly pitch: number;
  readonly velocity?: number;
  readonly group?: number;
  /** Who played it, by number: a roll on placed rows outlines it in that colour of its `marks.outlines` (#56). */
  readonly outline?: number;
  /** From elsewhere, read only: a roll on placed rows draws it faint (`marks.ghosts`), a step grid never edits it. */
  readonly ghost?: boolean;
}

/** The notes by start, with the longest's length, so the notes still sounding at a time are found from a start before it. */
export interface NoteIndex {
  readonly notes: readonly NoteEvent[];
  /** Indices into `notes`, by start. */
  readonly order: Uint32Array;
  readonly starts: Float64Array;
  readonly longest: number;
  /** The last end. */
  readonly end: number;
}

export function indexNotes(notes: readonly NoteEvent[]): NoteIndex {
  const order = Uint32Array.from(notes.keys()).sort((a, b) => notes[a]!.start - notes[b]!.start || a - b);
  const starts = Float64Array.from(order, (i) => notes[i]!.start);
  let longest = 0;
  let end = 0;
  for (const n of notes) ((longest = Math.max(longest, n.end - n.start)), (end = Math.max(end, n.end)));
  return { notes, order, starts, longest, end };
}

/** The first position in `starts` at or after `t`. */
function lowerBound(starts: Float64Array, t: number): number {
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (starts[mid]! < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * The notes sounding anywhere in [t0, t1] with a pitch in [lo, hi], each given to `each` (its index into the notes),
 * by start: those starting before t0 are looked at only as far back as the longest note.
 */
export function eachVisible(ix: NoteIndex, t0: number, t1: number, lo: number, hi: number, each: (i: number, n: NoteEvent) => void): void {
  const from = lowerBound(ix.starts, t0 - ix.longest);
  for (let k = from; k < ix.order.length && ix.starts[k]! <= t1; k++) {
    const i = ix.order[k]!;
    const n = ix.notes[i]!;
    if (n.end >= t0 && n.pitch >= lo && n.pitch <= hi) each(i, n);
  }
}

/** The note under a point (a time, a pitch within half a semitone of its row), the latest started where several are; -1 for none. */
export function noteAt(ix: NoteIndex, t: number, pitch: number): number {
  let found = -1;
  eachVisible(ix, t, t, pitch - 0.5, pitch + 0.5, (i, n) => {
    if (t < n.end && Math.abs(n.pitch - pitch) <= 0.5) found = i;
  });
  return found;
}
