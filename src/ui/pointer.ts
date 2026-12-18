// Lifted from yggi/cell-universe src/ui/pointer.ts @ e55a156, merged with yggi/webmidi src/ui/panels/drag.ts @ a5fb8d5
// (decision 010): a pointer followed from its press to its release, captured by the element pressed where it can be,
// so it stays that element's wherever the finger goes and several fingers move several controls; each move told, and
// the end told once whether it was let go, cancelled or its capture lost, the listeners gone after.

export function follow(e: PointerEvent, { move, end }: { move?: (ev: PointerEvent) => void; end?: (ev: PointerEvent) => void }): () => void {
  const el = e.currentTarget as HTMLElement;
  const id = e.pointerId;
  try {
    el.setPointerCapture?.(id);
  } catch {
    // (a pointer already gone: the follow still ends on its pointerup)
  }
  const onMove = (ev: PointerEvent) => ev.pointerId === id && move?.(ev);
  const onEnd = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    stop();
    end?.(ev);
  };
  function stop() {
    el.removeEventListener('pointermove', onMove);
    for (const type of ENDS) el.removeEventListener(type, onEnd);
  }
  el.addEventListener('pointermove', onMove);
  for (const type of ENDS) el.addEventListener(type, onEnd);
  return stop;
}
const ENDS = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
