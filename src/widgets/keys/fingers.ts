// Lifted from yggi/cell-studio src/ui/fingers.ts @ c9da3f3 (its pointer pattern yggi/jambot
// apps/web/src/components/Keyboard.svelte @ 8cdb6b8); velocityAt from yggi/webmidi src/core/keyboard.ts @ v0.18.0.
/**
 * The fingers on on-screen keys: each pointer holds the note it came down on until it lifts, is cancelled, or loses
 * its capture, so a phone plays chords (a finger each) and no key sticks. A pointer captured on press (in a try: a
 * synthetic or vanished pointer can't be) keeps its key when it slides off. Two fingers on one key strike it again,
 * and it lets go when the last lifts. The keyboard holds a focused key with Enter or Space. What sounds is the app's.
 */

/** What a finger needs of a pointer event (a PointerEvent is one; a test makes its own). */
export interface Touch {
  readonly pointerId: number;
  readonly pointerType?: string;
  readonly button?: number;
  readonly currentTarget: EventTarget | null;
  preventDefault(): void;
}

/** Where the fingers' notes go: the app's. */
export interface Play {
  press(note: number, velocity: number): void;
  release(note: number): void;
}

/** The softest velocity a key gives struck at its base; its far end gives 127 (as a piano's key: further down is louder). */
export const SOFTEST = 32;

/** The velocity (1 … 127) of a key struck `along` px from its base on a key `length` px long; outside it, its edge. */
export function velocityAt(along: number, length: number): number {
  const t = length > 0 && Number.isFinite(along) ? Math.max(0, Math.min(1, along / length)) : 1;
  return Math.round(SOFTEST + (127 - SOFTEST) * t);
}

export class Fingers {
  // which pointer (or key: below 0) holds which note, and how many hold each note
  #held = new Map<number, number>();
  #count = new Map<number, number>();

  constructor(private readonly play: Play) {}

  /** The notes held here now. */
  get notes(): ReadonlySet<number> {
    return new Set(this.#count.keys());
  }

  /** A pointer down on a key: it holds the note (a mouse's other buttons don't). */
  down(e: Touch, note: number, velocity: number): void {
    if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    try {
      (e.currentTarget as Element | null)?.setPointerCapture?.(e.pointerId);
    } catch {
      // (not capturable: pointerup and pointercancel still come to this key)
    }
    this.#hold(e.pointerId, note, velocity);
  }

  /** A pointer up, cancelled, or its capture lost: its note lets go when no other finger holds it. One not down: nothing. */
  up(e: Pick<Touch, 'pointerId'>): void {
    this.#let(e.pointerId);
  }

  /** Enter or Space on a focused key: held while down (a repeat is ignored). True: the key was the keyboard's. */
  keyDown(e: { readonly key: string; readonly repeat: boolean; preventDefault(): void }, note: number, velocity: number): boolean {
    if (e.key !== 'Enter' && e.key !== ' ') return false;
    e.preventDefault();
    if (!e.repeat) this.#hold(-1 - note, note, velocity);
    return true;
  }

  /** Enter or Space let go, or the key losing focus. */
  keyUp(note: number): void {
    this.#let(-1 - note);
  }

  /** Every note lets go (the keys gone, the window lost focus). */
  releaseAll(): void {
    for (const id of [...this.#held.keys()]) this.#let(id);
  }

  #hold(id: number, note: number, velocity: number): void {
    if (this.#held.has(id)) return;
    this.#held.set(id, note);
    this.#count.set(note, (this.#count.get(note) ?? 0) + 1);
    this.play.press(note, velocity);
  }

  #let(id: number): void {
    const note = this.#held.get(id);
    if (note === undefined) return;
    this.#held.delete(id);
    const left = (this.#count.get(note) ?? 1) - 1;
    if (left > 0) return void this.#count.set(note, left);
    this.#count.delete(note);
    this.play.release(note);
  }
}
