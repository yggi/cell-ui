/**
 * What `Through` (#63) shows of its notes, pure: which sides are drawn, the out side with what was asked carried under it,
 * what sounds at the time heard, and what has been played by then (an out side filled as it is played).
 */
import type { NoteEvent } from '../dsp/notes';

export type ThroughSides = 'in' | 'out' | 'both';

/** The sides drawn: those asked for, or by default those given notes (both when the in side is carried through). */
export function sidesOf(incoming: readonly NoteEvent[], outgoing: readonly NoteEvent[], carry: boolean, asked?: ThroughSides): ThroughSides {
  if (asked) return asked;
  if (incoming.length && (outgoing.length || carry)) return 'both';
  return outgoing.length ? 'out' : 'in';
}

/** The out side's notes: what left, over what was asked carried through as ghosts when `carry`. */
export const outSide = (incoming: readonly NoteEvent[], outgoing: readonly NoteEvent[], carry: boolean): readonly NoteEvent[] =>
  carry ? [...incoming.map((n) => ({ ...n, ghost: true })), ...outgoing] : outgoing;

/** The keys of the notes sounding at a time (begun, not yet ended), ghosts left out. */
export const soundingAt = (notes: readonly NoteEvent[], t: number): Set<number> =>
  new Set(notes.filter((n) => !n.ghost && n.start <= t && t < n.end).map((n) => Math.round(n.pitch)));

/** What has been played by a time: the notes begun, one still sounding cut at that time. */
export const playedBy = (notes: readonly NoteEvent[], t: number): NoteEvent[] => notes.filter((n) => n.start <= t).map((n) => (n.end > t ? { ...n, end: t } : n));
