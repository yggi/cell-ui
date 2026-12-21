// A panel's slots (decision 021): numbered in order, the hidden passed by, turned to a value or by a step, on a fake of elements.
import { describe, expect, it } from 'vitest';
import { slot, slotsIn, turned, turnSlot, TURN, type Turn } from './slots';

/** An element enough for `slot` and `slotsIn`: a dataset, its listeners, an aria-label, hidden or not. */
function control(label: string, hidden = false) {
  const on = new Map<string, (e: Event) => void>();
  return {
    dataset: {} as Record<string, string>,
    getAttribute: (k: string) => (k === 'aria-label' ? label : null),
    closest: (q: string) => (q === '[hidden]' && hidden ? {} : null),
    addEventListener: (t: string, f: (e: Event) => void) => void on.set(t, f),
    removeEventListener: (t: string) => void on.delete(t),
    dispatchEvent: (e: Event) => (on.get(e.type)?.(e), true),
    listening: () => on.has(TURN),
  };
}
const panelOf = (els: ReturnType<typeof control>[]) => ({ querySelectorAll: () => els.filter((e) => 'slot' in e.dataset) }) as unknown as ParentNode;

describe('a front panel’s slots', () => {
  it('turns to a value, or by a step, kept within 0 … 1', () => {
    expect(turned(0.5, { x: 0.2 })).toBe(0.2);
    expect(turned(0.5, { by: 0.1 })).toBeCloseTo(0.6);
    expect(turned(0.95, { by: 0.1 })).toBe(1);
    expect(turned(0.3, {})).toBe(0.3);
    expect(turned(0.3, { x: Number.NaN, by: -1 })).toBe(0);
  });

  it('numbers its controls in order, passing the hidden by, and turns each through its own onmove', () => {
    const moved: string[] = [];
    const els = [control('cutoff'), control('gone', true), control('level')];
    const values = [0.4, 0.9, 1];
    const done = els.map((el, i) =>
      slot(el as unknown as HTMLElement, () => ({ value: values[i]!, onmove: (x) => void moved.push(`${el.getAttribute('aria-label')} ${x.toFixed(2)}`) })),
    );
    const panel = panelOf(els);
    expect(slotsIn(panel).map((s) => `${s.n} ${s.label}`)).toEqual(['1 cutoff', '2 level']);
    if (typeof CustomEvent === 'undefined')
      (globalThis as { CustomEvent?: unknown }).CustomEvent = class extends Event {
        detail: Turn;
        constructor(t: string, o: { detail: Turn }) {
          super(t);
          this.detail = o.detail;
        }
      };
    expect(turnSlot(panel, 2, { by: -0.25 })?.label).toBe('level');
    expect(turnSlot(panel, 1, { x: 0.7 })?.label).toBe('cutoff');
    expect(turnSlot(panel, 3, { x: 0 })).toBeUndefined();
    expect(moved).toEqual(['level 0.75', 'cutoff 0.70']);
    done.forEach((d) => d.destroy());
    expect(els.some((e) => e.listening() || 'slot' in e.dataset)).toBe(false);
  });
});
