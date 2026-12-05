<!--
  A preset of the Plot (decision 002): a take's min and max a column at any zoom, and its playhead. Wheel or pinch
  zooms about the pointer, a drag pans; the view is bindable. Redrawn only when something changes.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { waveformSpec } from '../dsp/plot';
  import type { Geometry, Take } from '../web/render';
  import Plot from './Plot.svelte';

  interface Props {
    take: Take;
    /** Where playback is, seconds; none when it is still. */
    playhead?: number;
    /** The seconds shown, `[from, to]`. */
    view?: [number, number];
    channel?: number;
    look?: string;
    label?: string;
    /** An app's handles over the take (a selection, trim points), given the geometry: `fraction(g.x, seconds)`. */
    overlay?: Snippet<[Geometry]>;
    onframe?: (ms: number) => void;
  }

  let { take, playhead, view = $bindable(), channel = 0, look = 'flat', label = 'Waveform', overlay, onframe }: Props = $props();

  const duration = $derived((take.channels[0]?.length ?? 0) / take.sampleRate);
  const shown = $derived<[number, number]>(view ?? [0, duration || 1]);
  const spec = $derived(waveformSpec({ view: shown, look, playhead: false }));
  const sources = $derived({ take: { channels: [take.channels[channel] ?? take.channels[0]!], sampleRate: take.sampleRate } });
  // The playhead is an element moved by the compositor, so the take is redrawn only when the view changes.
  const at = $derived(playhead === undefined || playhead < shown[0] || playhead > shown[1] ? undefined : (playhead - shown[0]) / (shown[1] - shown[0]));

  let el: HTMLDivElement;
  let drag: { x: number; view: [number, number] } | undefined;

  /** The view clamped to the take, at least 64 samples wide. */
  function clamp([a, b]: [number, number]): [number, number] {
    const min = 64 / take.sampleRate;
    const span = Math.min(duration, Math.max(min, b - a));
    const from = Math.min(Math.max(0, a), duration - span);
    return [from, from + span];
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const [a, b] = shown;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      view = clamp([a + ((b - a) * e.deltaX) / r.width, b + ((b - a) * e.deltaX) / r.width]);
      return;
    }
    const at = a + ((e.clientX - r.left) / r.width) * (b - a);
    const k = Math.exp(e.deltaY * 0.002);
    view = clamp([at - (at - a) * k, at + (b - at) * k]);
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('[data-handle]')) return;
    drag = { x: e.clientX, view: shown };
    el.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent) {
    if (!drag) return;
    const [a, b] = drag.view;
    const ds = ((drag.x - e.clientX) / el.clientWidth) * (b - a);
    view = clamp([a + ds, b + ds]);
  }

  function keys(e: KeyboardEvent) {
    const [a, b] = shown;
    const step = (b - a) / 10;
    const k = { ArrowLeft: [-step, -step], ArrowRight: [step, step], '+': [step * 2, -step * 2], '-': [-step * 2, step * 2], Home: [-a, -b + (b - a)] }[e.key];
    if (!k) return;
    e.preventDefault();
    view = clamp([a + k[0]!, b + k[1]!]);
  }
</script>

<div
  class="waveform"
  bind:this={el}
  onwheel={wheel}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={() => (drag = undefined)}
  onkeydown={keys}
  role="slider"
  tabindex="0"
  aria-label="{label}: the view"
  aria-valuemin={0}
  aria-valuemax={duration}
  aria-valuenow={shown[0]}
  aria-valuetext="{shown[0].toFixed(2)} to {shown[1].toFixed(2)} s"
>
  <Plot {spec} {sources} live={false} {label} {overlay} {onframe} />
  {#if at !== undefined}<i class="playhead" style:left="{at * 100}%"></i>{/if}
</div>

<style>
  .waveform {
    position: relative;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: grab;
  }
  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 1.5px;
    background: var(--cell-ui-beam-core, #fff);
    pointer-events: none;
  }
  .waveform:focus-visible {
    outline: 2px solid var(--cell-ui-beam, #e6e2d6);
    outline-offset: 2px;
  }
</style>
