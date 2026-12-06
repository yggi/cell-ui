// What every edit layer's handle does (decision 005): a drag that reads the pointer back as a value along the view's
// x axis, and the keys that step it. Each handle is `data-handle`, so a widget's pan leaves it alone (`zoom.ts`).

import { valueAt } from '../../dsp/axis';
import { keyStep, stepped, valueAtPixel } from '../../dsp/edit';
import type { Geometry } from '../../web/render';

/** The value under a pointer, along the geometry's x axis, read against the layer it lies in. */
export function valueUnder(layer: HTMLElement, g: Geometry, e: PointerEvent): number {
  const r = layer.getBoundingClientRect();
  return valueAtPixel(g.x, e.clientX - r.left - g.box.x, g.box.w);
}

/** Where a value lies, CSS pixels from the layer's left, and whether it is in view. */
export function placeOf(g: Geometry, f: number): { px: number; shown: boolean } {
  return { px: g.box.x + f * g.box.w, shown: f >= 0 && f <= 1 };
}

/**
 * A handle's pointer and keys. `set` takes the new value; `ends` gives Home's and End's. A drag captures the
 * pointer on the handle, so its moves reach the handle wherever the pointer goes.
 */
export function handle(o: { layer: () => HTMLElement; g: () => Geometry; value: () => number; set: (v: number) => void; ends: () => [number, number] }) {
  let held = false;
  return {
    down(e: PointerEvent) {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      (e.currentTarget as HTMLElement).focus({ preventScroll: true });
      held = true;
    },
    move(e: PointerEvent) {
      if (held) o.set(valueUnder(o.layer(), o.g(), e));
    },
    up() {
      held = false;
    },
    key(e: KeyboardEvent): boolean {
      const by = keyStep(e.key, e.shiftKey);
      const v = by !== undefined ? stepped(o.g().x, o.value(), by) : e.key === 'Home' ? o.ends()[0] : e.key === 'End' ? o.ends()[1] : undefined;
      if (v === undefined) return false;
      e.preventDefault();
      e.stopPropagation();
      o.set(v);
      return true;
    },
  };
}

/** Home's and End's: the bounds where they are finite, the view's ends where not. */
export function endsOf(g: Geometry, bounds: readonly [number, number]): [number, number] {
  return [Number.isFinite(bounds[0]) ? bounds[0] : valueAt(g.x, 0), Number.isFinite(bounds[1]) ? bounds[1] : valueAt(g.x, 1)];
}
