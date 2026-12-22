// Where keys sit (yggi/cell-ui#10): a playing keyboard's keys placed across by webmidi's `keyboardLayout` (the app's,
// passed in: cell-ui has no runtime dependency), a roll's keys one a row, down; a roving tabindex over them. Pure.
// roveTo lifted from yggi/cell-studio src/ui/roving.ts @ c9da3f3. keyboardLayout, fitSpan, shiftSpan and spanOf lifted
// from yggi/cell-universe src/ui/keyboard.ts @ d3fd386 (keyboardLayout there from yggi/webmidi src/core/keyboard.ts @
// v0.18.0), so the keys place a span themselves where the app gives none (decision 011).

/** A key: its note, whether black, where it sits along the keys and how much of them it takes, in percent. */
export interface KeyPlace {
  readonly note: number;
  readonly black: boolean;
  /** Percent from the start: the left across, the top down. */
  readonly at: number;
  /** Percent of the length along the keys. */
  readonly size: number;
  /** What it shows on its face; absent, a C shows its name across and every key its name down. */
  readonly label?: string;
  /** The first of a lap (a C, a tonic): its name in full ink. */
  readonly first?: boolean;
}

/** A layout as webmidi's `keyboardLayout` gives it: percent from the left and wide. */
export interface AcrossLayout {
  readonly note: number;
  readonly black: boolean;
  readonly left: number;
  readonly width: number;
}

/** A playing keyboard's keys from webmidi's layout. */
export const keysAcross = (layout: readonly AcrossLayout[]): KeyPlace[] => layout.map((k) => ({ note: k.note, black: k.black, at: k.left, size: k.width }));

/** Whether a MIDI note is a black key. */
export const isBlack = (note: number): boolean => [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);

/** A row of a roll: its note (or value), and what the app calls it, a degree or a voice where not a semitone. */
export interface Row {
  readonly note: number;
  readonly label?: string;
  readonly black?: boolean;
  readonly first?: boolean;
}

/** A roll's keys, one an equal row, the first row given at the top. */
export const keysDown = (rows: readonly Row[]): KeyPlace[] =>
  rows.map((r, i) => ({
    note: r.note,
    black: r.black ?? false,
    at: (100 * i) / rows.length,
    size: 100 / rows.length,
    ...(r.label !== undefined ? { label: r.label } : {}),
    ...(r.first ? { first: true } : {}),
  }));

/** A roll's keys for every semitone from `high` at the top down to `low`, a C first of its lap. */
export function chromaticRows(low: number, high: number): Row[] {
  const out: Row[] = [];
  for (let n = high; n >= low; n--) out.push({ note: n, black: isBlack(n), first: ((n % 12) + 12) % 12 === 0 });
  return out;
}

const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;

/** A note's name in scientific pitch with sharps (C4 is MIDI 60): the default; an app with a theory names its own. */
export const noteName = (note: number): string => `${SHARPS[((note % 12) + 12) % 12]}${Math.floor(note / 12) - 1}`;

/**
 * A roving tabindex: a row of controls is one tab stop, the arrows move along it. Which control the key takes focus
 * to, from `at`, among `items` in their order; null: the key doesn't move it.
 */
export function roveTo<T>(items: readonly T[], at: T, key: string): T | null {
  const i = items.indexOf(at);
  if (i < 0 || !items.length) return null;
  const to = key === 'ArrowRight' || key === 'ArrowDown' ? i + 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? i - 1 : key === 'Home' ? 0 : key === 'End' ? items.length - 1 : null;
  return to === null ? null : items[Math.max(0, Math.min(items.length - 1, to))]!;
}

/** The keys `low` to `high` (MIDI notes) across, in percent over the white keys' width; a black key straddles the line after its white. */
export function keyboardLayout(low: number, high: number): AcrossLayout[] {
  const whites: number[] = [];
  for (let note = low; note <= high; note++) if (!isBlack(note)) whites.push(note);
  const width = 100 / Math.max(1, whites.length);
  const layout: AcrossLayout[] = [];
  for (let note = low; note <= high; note++) {
    if (!isBlack(note)) layout.push({ note, black: false, left: whites.indexOf(note) * width, width });
    else layout.push({ note, black: true, left: (whites.indexOf(note - 1) + 1) * width - width * 0.3, width: width * 0.6 });
  }
  return layout;
}

/** Where each key `low` to `high` starts, a share of the keyboard's width: the places a split may stand under `Zones` (decision 022), the note the first of the zone over it. */
export const keyStops = (low: number, high: number): { readonly note: number; readonly at: number }[] => keyboardLayout(low, high).map((k) => ({ note: k.note, at: k.left / 100 }));

/** The fewest and most octaves a span of keys shows. */
export const OCTAVES_MIN = 1;
export const OCTAVES_MAX = 8;
/** The narrowest a white key is drawn, in px: for a mouse, and for a finger. */
export const KEY_MIN = { fine: 28, coarse: 44 } as const;

/** The white keys from `low` to `high`. */
export function whitesIn(low: number, high: number): number {
  let n = 0;
  for (let note = low; note <= high; note++) if (!isBlack(note)) n++;
  return n;
}

/** A span of keys from C to C, inside MIDI's 0 … 127. */
export interface Span {
  readonly low: number;
  readonly high: number;
}

/**
 * The span shown in `width` px of a span wanted: all of it where each white key is at least `min` px, else as many whole
 * octaves as fit (at least one) about the wanted span's middle, so a span shrinks before its keys do.
 */
export function fitSpan(wanted: Span, width: number, min: number = KEY_MIN.fine): Span {
  if (!(width > 0) || whitesIn(wanted.low, wanted.high) * min <= width) return wanted;
  const octaves = Math.max(OCTAVES_MIN, Math.floor((width / min - 1) / 7));
  if (octaves >= Math.round((wanted.high - wanted.low) / 12)) return wanted;
  const middle = (wanted.low + wanted.high) / 2;
  const low = Math.max(0, Math.min(120 - 12 * octaves, 12 * Math.round((middle - 6 * octaves) / 12)));
  return { low, high: Math.min(127, low + 12 * octaves) };
}

/** A span moved by `by` octaves, or itself where that would leave MIDI's notes. */
export function shiftSpan(span: Span, by: number): Span {
  const low = span.low + 12 * by;
  const high = span.high + 12 * by;
  return low < 0 || high > 127 ? span : { low, high };
}

/** A span of `octaves` octaves (1 to 8) from the C of `octave` (4: middle C's). */
export function spanOf(octave: number, octaves: number): Span {
  const n = Math.max(OCTAVES_MIN, Math.min(OCTAVES_MAX, Math.round(octaves)));
  const low = Math.max(0, Math.min(120 - 12 * n, 12 * (Math.round(octave) + 1)));
  return { low, high: Math.min(127, low + 12 * n) };
}
