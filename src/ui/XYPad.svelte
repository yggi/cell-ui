<script lang="ts">
  /**
   * Lifted from yggi/webmidi src/ui/panels/XYPad.svelte @ a5fb8d5 (decision 010).
   * A pad with two values, x to the right and y up, each 0 … 1: pressed, the dot goes under the finger and follows it;
   * the arrows a step each way.
   */
  import { stepValue } from './keys';
  import { follow } from './pointer';

  interface Props {
    x: number;
    y: number;
    label: string;
    readout?: string | undefined;
    /** Its own colour, in place of the accent. */
    tint?: string | undefined;
    onpress?: (() => void) | undefined;
    onmove: (to: { x?: number; y?: number }) => void;
    onlift?: (() => void) | undefined;
  }

  let { x, y, label, readout, tint, onpress, onmove, onlift }: Props = $props();

  function down(e: PointerEvent) {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.focus();
    onpress?.();
    const rect = el.getBoundingClientRect();
    const at = (ev: PointerEvent) => (rect.width > 0 && rect.height > 0 ? { x: (ev.clientX - rect.left) / rect.width, y: 1 - (ev.clientY - rect.top) / rect.height } : {});
    onmove(at(e));
    follow(e, { move: (ev) => onmove(at(ev)), end: () => onlift?.() });
  }

  function key(e: KeyboardEvent) {
    const across = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    const to = stepValue(e.key, across ? x : y);
    if (to === undefined || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    onmove(across ? { x: to } : { y: to });
  }
</script>

<div
  class="xy"
  role="slider"
  tabindex="0"
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(x * 100)}
  aria-valuetext={readout ?? `${Math.round(x * 100)}, ${Math.round(y * 100)}`}
  style:--x={x}
  style:--y={y}
  style:--tint={tint}
  onpointerdown={down}
  onkeydown={key}
>
  <span class="line across" aria-hidden="true"></span>
  <span class="line up" aria-hidden="true"></span>
  <span class="dot" aria-hidden="true"></span>
</div>

<style>
  .xy {
    position: relative;
    width: calc(var(--cell-ui-unit) * 3.2);
    max-width: 100%;
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--cell-ui-line);
    border-radius: calc(var(--cell-ui-radius) * 2.5);
    /* a grid of quarters */
    background:
      repeating-linear-gradient(to right, transparent 0 calc(25% - 1px), color-mix(in oklab, var(--cell-ui-line) 60%, transparent) 0 25%),
      repeating-linear-gradient(to bottom, transparent 0 calc(25% - 1px), color-mix(in oklab, var(--cell-ui-line) 60%, transparent) 0 25%), var(--cell-ui-raise);
    cursor: crosshair;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  /* the two lines that cross under the dot */
  .line {
    position: absolute;
    background: color-mix(in oklab, var(--tint, var(--cell-ui-accent)) 55%, transparent);
  }
  .line.across {
    left: 0;
    right: 0;
    top: calc((1 - var(--y)) * 100%);
    height: 1px;
  }
  .line.up {
    top: 0;
    bottom: 0;
    left: calc(var(--x) * 100%);
    width: 1px;
  }
  .dot {
    position: absolute;
    left: calc(var(--x) * 100%);
    top: calc((1 - var(--y)) * 100%);
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
    border: 2px solid var(--cell-ui-raise);
    border-radius: 50%;
    background: var(--tint, var(--cell-ui-accent));
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
  }
  .xy:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 2px;
  }
</style>
