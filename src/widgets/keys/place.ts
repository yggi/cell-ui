// Where keys sit (yggi/cell-ui#10): a playing keyboard's keys placed across by webmidi's `keyboardLayout` (the app's,
// passed in: cell-ui has no runtime dependency), a roll's keys one a row, down; a roving tabindex over them. Pure.
// roveTo lifted from yggi/cell-studio src/ui/roving.ts @ c9da3f3.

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
