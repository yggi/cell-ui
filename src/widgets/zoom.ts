// A take's view zoomed and panned by wheel, pinch, drag and keys: Waveform's and Spectrograph's, so a take's two
// pictures move as one when they share a `view`.

export interface ZoomOptions {
  el: () => HTMLElement;
  /** The view shown, seconds. */
  shown: () => [number, number];
  set: (view: [number, number]) => void;
  /** The take's length, s. */
  duration: () => number;
  /** The narrowest view, s. */
  narrowest: () => number;
}

export function zoomPan(o: ZoomOptions) {
  let drag: { x: number; view: [number, number] } | undefined;

  /** The view clamped to the take, at least the narrowest. */
  const clamp = ([a, b]: [number, number]): [number, number] => {
    const duration = o.duration();
    const span = Math.min(duration, Math.max(o.narrowest(), b - a));
    const from = Math.min(Math.max(0, a), duration - span);
    return [from, from + span];
  };

  return {
    clamp,
    wheel(e: WheelEvent) {
      e.preventDefault();
      const r = o.el().getBoundingClientRect();
      const [a, b] = o.shown();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        o.set(clamp([a + ((b - a) * e.deltaX) / r.width, b + ((b - a) * e.deltaX) / r.width]));
        return;
      }
      const at = a + ((e.clientX - r.left) / r.width) * (b - a);
      const k = Math.exp(e.deltaY * 0.002);
      o.set(clamp([at - (at - a) * k, at + (b - at) * k]));
    },
    down(e: PointerEvent) {
      if (e.button !== 0 || (e.target as Element).closest('[data-handle]')) return;
      drag = { x: e.clientX, view: o.shown() };
      o.el().setPointerCapture(e.pointerId);
    },
    move(e: PointerEvent) {
      if (!drag) return;
      const [a, b] = drag.view;
      const ds = ((drag.x - e.clientX) / o.el().clientWidth) * (b - a);
      o.set(clamp([a + ds, b + ds]));
    },
    up() {
      drag = undefined;
    },
    keys(e: KeyboardEvent) {
      const [a, b] = o.shown();
      const step = (b - a) / 10;
      const k = { ArrowLeft: [-step, -step], ArrowRight: [step, step], '+': [step * 2, -step * 2], '-': [-step * 2, step * 2], Home: [-a, -b + (b - a)] }[e.key];
      if (!k) return;
      e.preventDefault();
      o.set(clamp([a + k[0]!, b + k[1]!]));
    },
  };
}
