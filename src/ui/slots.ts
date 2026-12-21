// Controls through a surface (decision 021): beside the notes a surface's regions carry (decision 011), a panel's played
// controls are its numbered slots, so a controller learned once to slots 1 … n turns whatever stands in them. A slot is
// an element that says `data-slot` (a `Knob` or a `Fader` does, by `slot`), numbered in document order within its panel;
// it is turned by an event dispatched on it (`TURN`), to a value (`x`, 0 … 1) or by a step (`by`), and the control
// answers as its own hand would, by its `onmove`. Plain TypeScript, no runes, as `surface.ts` is.

/** The event a slot is turned by. */
export const TURN = 'cell-ui-turn';

/** A turn: to a value 0 … 1, or by a step from where it stands (a relative encoder's). */
export interface Turn {
  readonly x?: number | undefined;
  readonly by?: number | undefined;
}

/** A slot on a panel: its number (from 1), the control's name, its element. */
export interface Slot {
  readonly n: number;
  readonly label: string;
  readonly el: Element;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** Where a turn puts a control standing at `value`: `x` where given, else `value` moved `by`; clamped to 0 … 1. */
export function turned(value: number, t: Turn): number {
  const to = t.x !== undefined && Number.isFinite(t.x) ? t.x : value + (t.by !== undefined && Number.isFinite(t.by) ? t.by : 0);
  return clamp01(to);
}

/** The slots within a panel, numbered in document order from 1; one inside a hidden element is passed by. */
export function slotsIn(root: ParentNode): Slot[] {
  return [...root.querySelectorAll('[data-slot]')].filter((el) => !el.closest('[hidden]')).map((el, i) => ({ n: i + 1, label: el.getAttribute('aria-label') ?? '', el }));
}

/** Slot `n` within a panel turned (decision 021): the slot turned, or none where there is no such slot. */
export function turnSlot(root: ParentNode, n: number, t: Turn): Slot | undefined {
  const slot = slotsIn(root)[n - 1];
  slot?.el.dispatchEvent(new CustomEvent<Turn>(TURN, { detail: t }));
  return slot;
}

/** What a control hands `slot`: where it stands, and how it moves. */
export interface Slotted {
  readonly value: number;
  readonly onmove: (x: number) => void;
}

/**
 * A control made a slot (a Svelte action): marked `data-slot`, and moved by its `onmove` as it is turned through its
 * panel. `get` is read at each turn, so the value and the handler may change.
 */
export function slot(node: HTMLElement, get: () => Slotted): { destroy: () => void } {
  node.dataset.slot = '';
  const on = (e: Event) => {
    const { value, onmove } = get();
    onmove(turned(value, (e as CustomEvent<Turn>).detail ?? {}));
  };
  node.addEventListener(TURN, on);
  return {
    destroy: () => {
      node.removeEventListener(TURN, on);
      delete node.dataset.slot;
    },
  };
}
