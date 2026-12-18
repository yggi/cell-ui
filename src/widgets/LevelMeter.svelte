<!--
  A preset of the Plot (decision 002): a tap's level after the gain, its peak held, a clip mark, and the trigger as
  a line across, the zone over it shaded; the gain and the trigger are handles bound by `bind:`. Over the meter, the
  app's take as a recorder shows it (yggi/cell-universe#14, #31): armed or previewing, its state in words and colour,
  the release counting down while it runs out, and a clip latched until it is pressed: the input's own (the take
  itself clipped) or only the gain's (the take is whole; the recipe would clip it), bound as `clip`.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { fraction } from '../dsp/axis';
  import { levelMeterSpec } from '../dsp/plot';
  import { onFrames } from '../web/frames';
  import type { Geometry } from '../web/render';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';
  import type { Clip, TakeState } from './types';

  interface Props {
    tap: Tap;
    /** dB added before the meter (and the take): −24 to +24. */
    gain?: number | undefined;
    /** The level a take starts at, dBFS. */
    trigger?: number | undefined;
    /** How long below the trigger ends a take, ms. */
    release?: number | undefined;
    /** The app's take: lit by state. */
    state?: TakeState | undefined;
    /** Whether the app is recording or only previewing. */
    armed?: boolean | undefined;
    /** A clip, latched until pressed or set back to null: the input's own, or the gain's only. */
    clip?: Clip | undefined;
    floor?: number | undefined;
    look?: string | undefined;
    label?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let {
    tap,
    gain = $bindable(0),
    trigger = $bindable(-30),
    release = 600,
    state: take = 'waiting',
    armed = false,
    clip = $bindable(null),
    floor = -60,
    look = 'flat',
    label = 'Level',
    onframe,
  }: Props = $props();

  const spec = $derived(levelMeterSpec({ channels: tap.channels, floor, look }));
  const sources = $derived({ tap, gain, trigger });

  const WORDS: Record<TakeState, string> = { waiting: 'Waiting', triggered: 'Over the trigger', recording: 'Recording', releasing: 'Releasing' };

  // The clip and the peak, read from the tap twenty times a second over its newest 4096 samples (85 ms at 48 kHz, so
  // no sample goes unread): a sample at full scale is the input's clip, one over it after the gain the gain's.
  const PEAK_HOLD = 1500;
  let peakDb = $state(-Infinity);
  let peakAt = 0;
  const buf = new Float32Array(4096);
  const stop = onFrames(
    (t) => {
      const k = 10 ** (gain / 20);
      let raw = 0;
      for (let c = 0; c < tap.channels; c++) {
        tap.read(buf, c);
        for (let i = 0; i < buf.length; i++) raw = Math.max(raw, Math.abs(buf[i]!));
      }
      if (raw >= 0.999) clip = 'input';
      else if (raw * k >= 1 && clip !== 'input') clip = 'gain';
      const db = 20 * Math.log10(raw * k);
      if (db >= peakDb || t - peakAt > PEAK_HOLD) ((peakDb = db), (peakAt = t));
    },
    () => 50,
  );
  onDestroy(stop);
  const peakText = $derived(peakDb < floor ? `< ${floor}` : `${peakDb > 0 ? '+' : ''}${peakDb.toFixed(1)}`);

  // The release counting down: restarted each time the state turns to releasing.
  let releases = $state(0);
  let was: TakeState = 'waiting';
  $effect.pre(() => {
    if (take === 'releasing' && was !== 'releasing') releases++;
    was = take;
  });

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
  <div class="zone" style:height="{y}%"></div>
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

<div class="level-meter" data-state={take} data-armed={armed} data-clip={clip ?? 'none'}>
  <div class="status" role="status">
    <span class="mode">{armed ? 'Armed' : 'Preview'}</span>
    <span class="state"><i></i>{WORDS[take]}</span>
    {#if take === 'releasing' && release > 0}
      {#key releases}<span class="countdown" style:animation-duration="{release}ms"></span>{/key}
    {/if}
  </div>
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
  </div>
  <div class="meter" bind:this={meter}>
    <Plot {spec} {sources} every={1000 / 30} {label} overlay={handles} {onframe} />
  </div>
  <div class="readout">
    <span class="value" title="Gain">{gain > 0 ? '+' : ''}{gain} dB</span>
    <span class="peak" title="Peak after the gain, held {PEAK_HOLD / 1000} s">{peakText}</span>
    <button
      class="clip"
      type="button"
      disabled={!clip}
      aria-label={clip === 'input' ? 'The input clipped: press to clear' : clip === 'gain' ? 'Over full scale after the gain: press to clear' : 'No clip'}
      title={clip === 'input'
        ? 'The input itself clipped: the take is clipped. Lower the source or its interface.'
        : clip === 'gain'
          ? 'Over full scale after the gain: the take is whole, the gain in its recipe would clip it.'
          : 'No clip since the last clear'}
      onclick={() => (clip = null)}
    >
      {clip === 'gain' ? 'Over' : 'Clip'}
    </button>
  </div>
</div>

<style>
  /*
   * The status over the meter, the gain's track beside it, the readout under it. The frame shows the mode at a glance:
   * armed, a red edge; recording, the edge lit; over the trigger or releasing, amber. Under 160 px the status takes two
   * lines, mode over state (#32: a 90 px meter's on 2 lines at most, a 200 px one's on 1).
   */
  .level-meter {
    --hot: var(--cell-ui-hot, #ff5a4a);
    --warn: var(--cell-ui-warn, #ffb224);
    container-type: inline-size;
    display: grid;
    grid-template-columns: 28px 1fr;
    grid-template-rows: auto 1fr auto;
    gap: 6px 8px;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    padding: 6px;
    border: 1px solid var(--cell-ui-grid);
    border-radius: 4px;
    font:
      11px/1.2 system-ui,
      sans-serif;
    color: var(--cell-ui-ink, rgba(230, 226, 214, 0.6));
  }
  .level-meter[data-armed='true'] {
    border-color: var(--hot);
  }
  .level-meter[data-state='recording'] {
    box-shadow:
      0 0 0 1px var(--hot),
      0 0 10px color-mix(in srgb, var(--hot) 45%, transparent);
  }
  .level-meter[data-state='triggered'],
  .level-meter[data-state='releasing'] {
    border-color: var(--warn);
  }
  .status {
    grid-column: 1 / -1;
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
    padding-bottom: 4px;
    min-width: 0;
  }
  .mode {
    padding: 1px 5px;
    border: 1px solid currentColor;
    border-radius: 3px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  [data-armed='true'] .mode {
    color: var(--cell-ui-face, #111);
    background: var(--hot);
    border-color: var(--hot);
  }
  .state {
    display: flex;
    gap: 6px;
    align-items: center;
    white-space: nowrap;
  }
  .state i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--cell-ui-grid);
  }
  [data-state='triggered'] .state,
  [data-state='releasing'] .state {
    color: var(--warn);
  }
  [data-state='triggered'] .state i,
  [data-state='releasing'] .state i {
    background: var(--warn);
  }
  [data-state='recording'] .state {
    color: var(--hot);
  }
  [data-state='recording'] .state i {
    background: var(--hot);
    box-shadow: 0 0 6px var(--hot);
  }
  /* the release running out: a line under the status, shrinking over the release */
  .countdown {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 2px;
    width: 100%;
    background: var(--warn);
    transform-origin: left;
    animation-name: run-out;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
  }
  @keyframes run-out {
    to {
      transform: scaleX(0);
    }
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
  .meter {
    position: relative;
    min-height: 120px;
  }
  .zone {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    background: color-mix(in srgb, var(--warn) 7%, transparent);
    pointer-events: none;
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
    color: var(--warn);
    white-space: nowrap;
  }
  .trigger:focus-visible,
  .knob:focus-visible {
    outline: 2px solid var(--warn);
  }
  .readout {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    align-items: center;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .peak {
    margin-left: auto;
  }
  .clip {
    font: inherit;
    font-weight: 600;
    text-transform: uppercase;
    padding: 1px 6px;
    border-radius: 3px;
    border: 1px solid var(--cell-ui-grid);
    background: transparent;
    color: var(--cell-ui-grid);
    cursor: pointer;
  }
  .clip:disabled {
    cursor: default;
  }
  [data-clip='input'] .clip {
    background: var(--hot);
    border-color: var(--hot);
    color: var(--cell-ui-face, #111);
  }
  [data-clip='gain'] .clip {
    border-color: var(--warn);
    color: var(--warn);
  }
  @container (width < 160px) {
    .status {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
