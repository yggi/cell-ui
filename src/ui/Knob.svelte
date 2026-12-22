<script lang="ts">
  /**
   * Lifted from yggi/webmidi src/ui/panels/Knob.svelte @ a5fb8d5 (decision 010).
   * A knob, 0 … 1 over three quarters of a turn: dragged up or to the right to turn it up, the arrows a step, a double
   * press back to where it rests. `onpress` and `onlift` bracket a hand on it, so an app can leave it alone meanwhile.
   * Given a `centre` (decision 023), it is drawn from there with a notch, and a drag sticks there (a pan's); given
   * `stops`, it takes only those, ticked around it, a key a stop (a choice's).
   */
  import { knobArc, knobAt, knobKey } from './knob';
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
    /** The share it is drawn from, notched, and sticks at while dragged near it (a pan's 0.5). */
    centre?: number | undefined;
    /** How many places it takes, evenly over its travel, each ticked (a choice's). */
    stops?: number | undefined;
    onpress?: (() => void) | undefined;
    onmove: (x: number) => void;
    onlift?: (() => void) | undefined;
  }

  let { value, label, readout, rest = 0, tint, centre, stops, onpress, onmove, onlift }: Props = $props();

  const shape = $derived({ centre, stops });
  /** Moved to `x`, as its shape takes it, said only where it moves. */
  const to = (x: number, held = false) => {
    const v = knobAt(x, shape, held);
    if (v !== value) onmove(v);
  };
  const arc = $derived(knobArc(value, centre ?? 0));
  /** Its ticks, as shares: each stop, or its centre. */
  const ticks = $derived(stops !== undefined && stops >= 2 ? Array.from({ length: stops }, (_, i) => i / (stops - 1)) : centre !== undefined ? [centre] : []);

  /** How far a drag goes for the whole range, in px. */
  const TRAVEL = 170;
  const R = 19;
  const ARC = 2 * Math.PI * R * 0.75;

  function down(e: PointerEvent) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).focus();
    onpress?.();
    const from = { value, x: e.clientX, y: e.clientY };
    follow(e, { move: (ev) => to(from.value + (from.y - ev.clientY + ev.clientX - from.x) / TRAVEL, true), end: () => onlift?.() });
  }

  function key(e: KeyboardEvent) {
    const x = knobKey(e.key, value, shape);
    if (x === undefined) return;
    e.preventDefault();
    to(x);
  }
</script>

<div
  class="knob"
  role="slider"
  tabindex="0"
  use:slot={() => ({ value, onmove: (x: number) => to(x) })}
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(value * 100)}
  aria-valuetext={readout}
  style:--tint={tint}
  onpointerdown={down}
  onkeydown={key}
  ondblclick={() => to(rest)}
>
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <g transform="rotate(135 24 24)" fill="none" stroke-width="3.5" stroke-linecap="round">
      <circle class="track" cx="24" cy="24" r={R} stroke-dasharray="{ARC} 200" />
      {#if arc.length > 0.004}<circle class="arc" cx="24" cy="24" r={R} stroke-dasharray="{ARC * arc.length} 200" stroke-dashoffset={-ARC * arc.from} />{/if}
    </g>
    {#each ticks as t (t)}<line class="tick" class:centre={t === centre} x1="24" y1="0.5" x2="24" y2="2.5" transform="rotate({-135 + 270 * t} 24 24)" />{/each}
    <circle class="cap" cx="24" cy="24" r="13.5" />
    <line class="mark" x1="24" y1="13" x2="24" y2="19.5" transform="rotate({-135 + 270 * value} 24 24)" />
  </svg>
</div>

<style>
  .knob {
    width: var(--cell-ui-unit);
    aspect-ratio: 1;
    border-radius: 50%;
    cursor: ns-resize;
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
  .tick {
    stroke: var(--cell-ui-faint);
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  .tick.centre {
    stroke: var(--cell-ui-text);
    stroke-width: 2;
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
