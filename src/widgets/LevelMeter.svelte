<!--
  A preset of the Plot (decision 002): a tap's level after the gain, its peak held, a clip mark, and the trigger as
  a line across; the gain and the trigger are handles bound by `bind:`, the release written under the trigger, and
  a lamp for the state of an app's take (the app's to keep: yggi/cell-universe#14).
-->
<script lang="ts">
  import { fraction } from '../dsp/axis';
  import { levelMeterSpec } from '../dsp/plot';
  import type { Geometry } from '../web/render';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';
  import type { TakeState } from './types';

  interface Props {
    tap: Tap;
    /** dB added before the meter (and the take): −24 to +24. */
    gain?: number;
    /** The level a take starts at, dBFS. */
    trigger?: number;
    /** How long below the trigger ends a take, ms. */
    release?: number;
    /** The app's take: lit by state. */
    state?: TakeState;
    /** Whether the app is recording or only previewing. */
    armed?: boolean;
    floor?: number;
    look?: string;
    label?: string;
    onframe?: (ms: number) => void;
  }

  let {
    tap,
    gain = $bindable(0),
    trigger = $bindable(-30),
    release = 600,
    state = 'waiting',
    armed = false,
    floor = -60,
    look = 'flat',
    label = 'Level',
    onframe,
  }: Props = $props();

  const spec = $derived(levelMeterSpec({ channels: tap.channels, floor, look }));
  const sources = $derived({ tap, gain, trigger });

  let meter: HTMLDivElement;
  let gainTrack: HTMLDivElement;

  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  const GAIN: [number, number] = [-24, 24];

  function dragTrigger(e: PointerEvent) {
    const r = meter.getBoundingClientRect();
    trigger = Math.round(clamp(floor * ((e.clientY - r.top) / r.height), floor, 0) * 2) / 2;
  }
  function dragGain(e: PointerEvent) {
    const r = gainTrack.getBoundingClientRect();
    gain = Math.round(clamp(GAIN[1] - ((e.clientY - r.top) / r.height) * (GAIN[1] - GAIN[0]), GAIN[0], GAIN[1]) * 2) / 2;
  }
  function pointer(handler: (e: PointerEvent) => void) {
    return (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      el.setPointerCapture(e.pointerId);
      handler(e);
      const move = (m: PointerEvent) => handler(m);
      const up = () => (el.removeEventListener('pointermove', move), el.removeEventListener('pointerup', up));
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
    };
  }
  function keyed(get: () => number, set: (v: number) => void, [lo, hi]: [number, number]) {
    return (e: KeyboardEvent) => {
      const step = e.shiftKey ? 6 : 0.5;
      const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: 6, PageDown: -6 }[e.key];
      if (d === undefined) return;
      e.preventDefault();
      set(clamp(get() + d, lo, hi));
    };
  }
</script>

{#snippet handles(g: Geometry)}
  {@const y = (1 - fraction(g.y, trigger)) * 100}
  <div
    class="trigger"
    style:top="{y}%"
    data-handle
    role="slider"
    tabindex="0"
    aria-label="Trigger"
    aria-valuemin={floor}
    aria-valuemax={0}
    aria-valuenow={trigger}
    aria-valuetext="{trigger} dBFS"
    onpointerdown={pointer(dragTrigger)}
    onkeydown={keyed(
      () => trigger,
      (v) => (trigger = v),
      [floor, 0],
    )}
  >
    <span>{trigger}</span>
  </div>
{/snippet}

<div class="level-meter">
  <div class="gain" bind:this={gainTrack}>
    <div
      class="knob"
      style:top="{((GAIN[1] - gain) / (GAIN[1] - GAIN[0])) * 100}%"
      data-handle
      role="slider"
      tabindex="0"
      aria-label="Gain"
      aria-valuemin={GAIN[0]}
      aria-valuemax={GAIN[1]}
      aria-valuenow={gain}
      aria-valuetext="{gain > 0 ? '+' : ''}{gain} dB"
      onpointerdown={pointer(dragGain)}
      onkeydown={keyed(
        () => gain,
        (v) => (gain = v),
        GAIN,
      )}
    ></div>
    <span class="value">{gain > 0 ? '+' : ''}{gain} dB</span>
  </div>
  <div class="meter" bind:this={meter}>
    <Plot {spec} {sources} every={1000 / 30} {label} overlay={handles} {onframe} />
  </div>
  <div class="lamp" data-state={state} data-armed={armed} role="status">
    <span><i></i>{state}</span>{#if !armed}<span>(preview)</span>{/if}<span class="release">· release {release} ms</span>
  </div>
</div>

<style>
  .level-meter {
    container-type: inline-size;
    display: grid;
    grid-template-columns: 28px 1fr;
    grid-template-rows: 1fr auto;
    gap: 6px 8px;
    width: 100%;
    height: 100%;
    font:
      11px/1.2 system-ui,
      sans-serif;
    color: var(--cell-ui-ink, rgba(230, 226, 214, 0.6));
  }
  .gain {
    position: relative;
    border-radius: 3px;
    background: linear-gradient(var(--cell-ui-grid), var(--cell-ui-grid)) center / 2px 100% no-repeat;
    touch-action: none;
  }
  .knob {
    position: absolute;
    left: 2px;
    right: 2px;
    height: 12px;
    margin-top: -6px;
    border-radius: 3px;
    background: var(--cell-ui-beam, #e6e2d6);
    cursor: ns-resize;
  }
  .value {
    position: absolute;
    bottom: -18px;
    left: -4px;
    white-space: nowrap;
  }
  .meter {
    position: relative;
    min-height: 120px;
  }
  .trigger {
    position: absolute;
    left: 0;
    right: 0;
    height: 16px;
    margin-top: -8px;
    cursor: ns-resize;
    touch-action: none;
  }
  .trigger span {
    position: absolute;
    right: 4px;
    top: 9px;
    color: var(--cell-ui-warn, #ffb224);
    white-space: nowrap;
  }
  .trigger:focus-visible,
  .knob:focus-visible {
    outline: 2px solid var(--cell-ui-warn, #ffb224);
  }
  /*
   * The caption wraps between its words, never inside one (#32). Whole it needs about 210 px beside the gain, so the
   * release shows from a 260 px meter (an app shows it beside its own control too); under 160 px the caption takes
   * the meter's whole width on a row of its own, below the gain's value. A 90 px meter's caption takes 2 lines, a
   * 200 px one's 1.
   */
  .lamp {
    grid-column: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 0 6px;
    align-items: center;
    min-width: 0;
  }
  .lamp span {
    display: flex;
    gap: 6px;
    align-items: center;
    white-space: nowrap;
  }
  @container (width < 260px) {
    .lamp .release {
      display: none;
    }
  }
  @container (width < 160px) {
    .lamp {
      grid-column: 1 / -1;
      grid-row: 3;
      margin-top: 14px;
    }
  }
  .lamp i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--cell-ui-grid);
  }
  .lamp[data-state='triggered'] i,
  .lamp[data-state='releasing'] i {
    background: var(--cell-ui-warn, #ffb224);
  }
  .lamp[data-state='recording'] i {
    background: var(--cell-ui-hot, #ff5a4a);
    box-shadow: 0 0 6px var(--cell-ui-hot, #ff5a4a);
  }
</style>
