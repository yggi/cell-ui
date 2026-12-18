// Lifted from yggi/cell-universe src/ui/surface.svelte.ts @ d3fd386, its state made a callback (its decisions 178 and 179), with the bookkeeping
// of yggi/cell-ui src/widgets/keys/fingers.ts @ d0ae24b (itself from yggi/cell-studio src/ui/fingers.ts @ c9da3f3).
// A surface played by hand (decision 011): the one core under the keys and the pads. Its regions are its elements
// that carry a note (`data-note`), wherever and however they are drawn, so a geometry is only a layout of them. Every
// finger is a pointer of its own (16 at most); a finger sliding off a region onto another lets the one go and strikes
// the other, and back onto one after none plays again; two fingers on one region sound it until the last lifts;
// struck further along a region is louder (down a key, or rightwards where it says `data-along="x"`), or every strike
// is one velocity; Space or Enter on a focused region strikes it. It says what is struck and let go, and plays nothing.

/** A region struck (`on`) or let go, and how hard: what a surface says. */
export interface Struck {
  readonly note: number;
  readonly velocity: number;
  readonly on: boolean;
}

/** The softest velocity a region gives struck at its start; its far end gives 127 (as a piano's key: lower is louder). */
export const SOFTEST = 32;

/** The velocity (1 … 127) of a region struck `along` px into a region `length` px long; outside it, its edge. */
export function velocityAt(along: number, length: number): number {
  const t = length > 0 && Number.isFinite(along) ? Math.max(0, Math.min(1, along / length)) : 1;
  return Math.round(SOFTEST + (127 - SOFTEST) * t);
}

/** The most fingers held at once; past it a pointer is ignored until one lifts. */
export const FINGERS = 16;

/** The velocity a key of the computer's keyboard strikes at, where strikes go by where they land. */
export const KEYED = 100;

/** How a surface is struck: by where along a region (`along`), or every strike at one velocity. */
export type Strike = 'along' | number;

/** The region under a point inside `within`, and how far along it the point is (0 to 1); null off every region. */
function regionAt(within: HTMLElement, x: number, y: number): { note: number; along: number; length: number } | null {
  const el = within.ownerDocument.elementFromPoint(x, y)?.closest<HTMLElement>('[data-note]');
  if (!el || !within.contains(el)) return null;
  const note = Number(el.dataset.note);
  if (!Number.isFinite(note)) return null;
  const r = el.getBoundingClientRect();
  return el.dataset.along === 'x' ? { note, along: x - r.left, length: r.width } : { note, along: y - r.top, length: r.height };
}

/** The fingers on a surface: what each holds, and the notes held here. */
export class Touches {
  /** The notes held here now, by a finger or a key; a component mirrors it in its own state by `onheld`. */
  notes: ReadonlySet<number> = new Set();
  // which pointer (or key of the computer's: below 0) holds which note (-1: down, off every region), and how many hold each note
  readonly #held = new Map<number, number>();
  readonly #count = new Map<number, number>();
  readonly #say: () => ((e: Struck) => void) | undefined;
  readonly #strike: () => Strike;
  readonly #onheld: ((notes: ReadonlySet<number>) => void) | undefined;

  /**
   * `say` and `strike` are read at each event, so a surface's handler and velocity may change; `onheld` hears the notes
   * held as they change. Plain TypeScript, no runes, so a consumer's dependency optimizer takes it as any module.
   */
  constructor(say: () => ((e: Struck) => void) | undefined, strike: () => Strike = () => 'along', onheld?: (notes: ReadonlySet<number>) => void) {
    this.#say = say;
    this.#strike = strike;
    this.#onheld = onheld;
  }

  /** Whether a note is held here. */
  holds = (note: number): boolean => this.notes.has(note);

  #hold(id: number, note: number, velocity: number): void {
    this.#held.set(id, note);
    this.#count.set(note, (this.#count.get(note) ?? 0) + 1);
    this.notes = new Set(this.#count.keys());
    this.#onheld?.(this.notes);
    this.#say()?.({ note, velocity, on: true });
  }

  #let(id: number, keep = false): void {
    const note = this.#held.get(id);
    if (keep) this.#held.set(id, -1);
    else this.#held.delete(id);
    if (note === undefined || note < 0) return;
    const left = (this.#count.get(note) ?? 1) - 1;
    if (left > 0) return void this.#count.set(note, left);
    this.#count.delete(note);
    this.notes = new Set(this.#count.keys());
    this.#onheld?.(this.notes);
    this.#say()?.({ note, velocity: 0, on: false });
  }

  /** A pointer's event on the surface (down, move, up, cancel, capture lost), the surface its current target. */
  pointer = (e: PointerEvent): void => {
    if (!this.#say()) return;
    const el = e.currentTarget as HTMLElement;
    if (e.type === 'pointerdown') {
      if (e.button > 0 || this.#held.has(e.pointerId) || [...this.#held.keys()].filter((id) => id >= 0).length >= FINGERS) return;
      e.preventDefault();
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // (a pointer already gone: its up and cancel still come here)
      }
    } else if (!this.#held.has(e.pointerId)) return;
    const live = e.type === 'pointerdown' || e.type === 'pointermove';
    const now = live ? regionAt(el, e.clientX, e.clientY) : null;
    const held = this.#held.get(e.pointerId);
    if (now && now.note === held) return;
    if (held !== undefined) this.#let(e.pointerId, live);
    if (now) {
      const s = this.#strike();
      this.#hold(e.pointerId, now.note, s === 'along' ? velocityAt(now.along, now.length) : s);
    } else if (e.type === 'pointerdown') this.#held.set(e.pointerId, -1);
  };

  /** Space or Enter on a focused region: struck as it goes down (a repeat ignored), let go as it comes up. */
  key = (e: KeyboardEvent, note: number): boolean => {
    if ((e.key !== ' ' && e.key !== 'Enter') || !this.#say()) return false;
    e.preventDefault();
    const id = -1 - note;
    if (e.type === 'keydown') {
      if (!e.repeat && !this.#held.has(id)) {
        const s = this.#strike();
        this.#hold(id, note, s === 'along' ? KEYED : s);
      }
    } else this.#let(id);
    return true;
  };

  /** A focused region left: its key let go. */
  blur = (note: number): void => this.#let(-1 - note);

  /** Every note held let go: as the regions change, the window loses focus, or the surface goes. */
  letGo = (): void => {
    for (const id of [...this.#held.keys()]) this.#let(id);
  };
}
