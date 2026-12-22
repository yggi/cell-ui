<script lang="ts">
  /**
   * Lifted from yggi/webmidi src/ui/panels/Fader.svelte @ a5fb8d5 (decision 010).
   * A fader, 0 at the bottom, 1 at the top: pressed anywhere on its track it goes there and follows the finger; the
   * arrows a step. It takes the height its place gives it, at least `--cell-ui-fader`, so one shown full screen is long.
   */
  import { stepValue } from './keys';
  import { follow } from './pointer';
  import { slot } from './slots';

  interface Props {
    value: number;
    label: string;
    readout?: string | undefined;
    /** Its own colour, in place of the accent. */
    tint?: string | undefined;
    onpress?: (() => void) | undefined;
    onmove: (x: number) => void;
    onlift?: (() => void) | undefined;
  }

  let { value, label, readout, tint, onpress, onmove, onlift }: Props = $props();

  /** The cap's height, in px: the finger's place is the cap's middle. */
  const CAP = 22;

  function down(e: PointerEvent) {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.focus();
    onpress?.();
    const rect = el.getBoundingClientRect();
    const at = (ev: PointerEvent) => (rect.height > CAP ? 1 - (ev.clientY - rect.top - CAP / 2) / (rect.height - CAP) : value);
    onmove(at(e));
    follow(e, { move: (ev) => onmove(at(ev)), end: () => onlift?.() });
  }

  function key(e: KeyboardEvent) {
    const to = stepValue(e.key, value);
    if (to === undefined) return;
    e.preventDefault();
    onmove(to);
  }
</script>

<div
  class="fader"
  role="slider"
  tabindex="0"
  use:slot={() => ({ value, onmove })}
  aria-orientation="vertical"
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(value * 100)}
  aria-valuetext={readout}
  style:--x={value}
  style:--cap="{CAP}px"
  style:--tint={tint}
  onpointerdown={down}
  onkeydown={key}
>
  <span class="slot" aria-hidden="true"></span>
  <span class="cap" aria-hidden="true"></span>
</div>

<style>
  .fader {
    position: relative;
    flex: 1;
    width: 44px;
    min-height: var(--cell-ui-fader);
    border-radius: calc(var(--cell-ui-radius) * 2);
    cursor: ns-resize;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .fader:active {
    cursor: grabbing;
  }
  /* the slot the cap runs in, filled up to it */
  .slot {
    position: absolute;
    top: calc(var(--cap) / 2);
    bottom: calc(var(--cap) / 2);
    left: calc(50% - 3px);
    width: 6px;
    border-radius: 3px;
    background: linear-gradient(to top, var(--tint, var(--cell-ui-accent)) calc(var(--x) * 100%), var(--cell-ui-line) 0);
    box-shadow: 0 0 0 1px color-mix(in oklab, var(--cell-ui-text) 8%, transparent) inset;
  }
  .cap {
    position: absolute;
    left: 3px;
    right: 3px;
    bottom: calc(var(--x) * (100% - var(--cap)));
    height: var(--cap);
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-raise);
    box-shadow:
      0 2px 4px rgb(0 0 0 / 0.22),
      0 1px 0 rgb(255 255 255 / 0.25) inset;
  }
  /* the line across the cap, where it reads */
  .cap::after {
    content: '';
    position: absolute;
    top: calc(50% - 1px);
    left: 5px;
    right: 5px;
    height: 2px;
    border-radius: 1px;
    background: var(--cell-ui-text);
  }
  .fader:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 2px;
  }
</style>
