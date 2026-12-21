<script lang="ts">
  /**
   * Lifted from yggi/webmidi src/ui/panels/Knob.svelte @ a5fb8d5 (decision 010).
   * A knob, 0 … 1 over three quarters of a turn: dragged up or to the right to turn it up, the arrows a step, a double
   * press back to where it rests. `onpress` and `onlift` bracket a hand on it, so an app can leave it alone meanwhile.
   */
  import { stepValue } from './keys';
  import { follow } from './pointer';
  import { slot } from './slots';

  interface Props {
    value: number;
    label: string;
    /** What it reads as: the number on the wire, a level in dB. */
    readout?: string | undefined;
    /** Where a double press puts it. */
    rest?: number | undefined;
    /** Its own colour, in place of the accent. */
    tint?: string | undefined;
    onpress?: (() => void) | undefined;
    onmove: (x: number) => void;
    onlift?: (() => void) | undefined;
  }

  let { value, label, readout, rest = 0, tint, onpress, onmove, onlift }: Props = $props();

  /** How far a drag goes for the whole range, in px. */
  const TRAVEL = 170;
  const R = 19;
  const ARC = 2 * Math.PI * R * 0.75;

  function down(e: PointerEvent) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).focus();
    onpress?.();
    const from = { value, x: e.clientX, y: e.clientY };
    follow(e, { move: (ev) => onmove(from.value + (from.y - ev.clientY + ev.clientX - from.x) / TRAVEL), end: () => onlift?.() });
  }

  function key(e: KeyboardEvent) {
    const to = stepValue(e.key, value);
    if (to === undefined) return;
    e.preventDefault();
    onmove(to);
  }
</script>

<div
  class="knob"
  role="slider"
  tabindex="0"
  use:slot={() => ({ value, onmove })}
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(value * 100)}
  aria-valuetext={readout}
  style:--tint={tint}
  onpointerdown={down}
  onkeydown={key}
  ondblclick={() => onmove(rest)}
>
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <g transform="rotate(135 24 24)" fill="none" stroke-width="3.5" stroke-linecap="round">
      <circle class="track" cx="24" cy="24" r={R} stroke-dasharray="{ARC} 200" />
      {#if value > 0.004}<circle class="arc" cx="24" cy="24" r={R} stroke-dasharray="{ARC * value} 200" />{/if}
    </g>
    <circle class="cap" cx="24" cy="24" r="13.5" />
    <line class="mark" x1="24" y1="13" x2="24" y2="19.5" transform="rotate({-135 + 270 * value} 24 24)" />
  </svg>
</div>

<style>
  .knob {
    width: var(--cell-ui-unit);
    aspect-ratio: 1;
    border-radius: 50%;
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .knob:active {
    cursor: grabbing;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .track {
    stroke: var(--cell-ui-line);
  }
  .arc {
    stroke: var(--tint, var(--cell-ui-accent));
  }
  .cap {
    fill: var(--cell-ui-raise);
    stroke: var(--cell-ui-line);
    stroke-width: 1;
    filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.22));
  }
  .mark {
    stroke: var(--cell-ui-text);
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .knob:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 3px;
  }
</style>
