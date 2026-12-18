<!--
  A preset of the Plot (decision 002): a take's spectrogram, or with `transform="wavelet"` its scalogram (Scalogram), computed in the analysis worker (decision 004) and
  drawn as it fills; zoomed and panned as Waveform is, so the two share one `view`. Zoomed in past what the whole
  take's columns show, the span in view is computed again, finer, and drawn over it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { spectrographSpec } from '../dsp/plot';
  import type { Spectrogram } from '../dsp/spectrogram';
  import type { Geometry, Take } from '../web/render';
  import { analysis, type Analysis } from '../web/worker';
  import Plot from './Plot.svelte';
  import { zoomPan } from './zoom';

  interface Props {
    take: Take;
    playhead?: number | undefined;
    /** The seconds shown, `[from, to]`: bind the same one to a Waveform. */
    view?: [number, number] | undefined;
    channel?: number | undefined;
    colour?: 'pitch' | 'ramp' | undefined;
    floor?: number | undefined;
    look?: string | undefined;
    label?: string | undefined;
    /** Fourier's spectrogram, or the wavelets' scalogram (yggi/cell-ui#9). */
    transform?: 'fourier' | 'wavelet' | undefined;
    /** The analysis worker: the page's one by default. */
    worker?: Analysis | undefined;
    overlay?: Snippet<[Geometry]> | undefined;
    onframe?: ((ms: number) => void) | undefined;
    /** Called once the whole take's spectrogram is ready, with how long it took, ms. */
    onready?: ((ms: number) => void) | undefined;
  }

  let {
    take,
    playhead,
    view = $bindable(),
    channel = 0,
    colour = 'pitch',
    floor = -90,
    look = 'flat',
    label = 'Spectrograph',
    transform = 'fourier',
    worker,
    overlay,
    onframe,
    onready,
  }: Props = $props();

  const duration = $derived((take.channels[0]?.length ?? 0) / take.sampleRate);
  const shown = $derived<[number, number]>(view ?? [0, duration || 1]);
  const samples = $derived(take.channels[channel] ?? take.channels[0]!);
  const spec = $derived(spectrographSpec({ view: shown, colour, floor, look, reading: transform === 'wavelet' ? 'cwt' : 'spectrogram' }));
  let grid = $state.raw<Spectrogram>();
  let detail = $state.raw<Spectrogram>();
  const sources = $derived({ grid, detail });
  const at = $derived(playhead === undefined || playhead < shown[0] || playhead > shown[1] ? undefined : (playhead - shown[0]) / (shown[1] - shown[0]));

  let el: HTMLDivElement;
  let width = $state(0);
  const zoom = zoomPan({ el: () => el, shown: () => shown, set: (v) => (view = v), duration: () => duration, narrowest: () => 4096 / take.sampleRate });

  const source = $derived(worker ?? analysis());
  const fine = $derived(source.requester());

  // The whole take, once a take.
  $effect(() => {
    const r = source.requester();
    const t0 = performance.now();
    grid = detail = undefined;
    r.spectrogram({ samples, sampleRate: take.sampleRate }, { floorDb: floor, transform }, (g) => {
      grid = g;
      if (g.ready === g.columns) onready?.(performance.now() - t0);
    });
    return () => r.stop();
  });

  // The span in view, finer, when the whole take's columns are fewer than a column every 2 CSS pixels there.
  let wait: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const [a, b] = shown;
    const whole = grid;
    if (!whole || !width) return;
    const cols = ((b - a) * take.sampleRate) / whole.hop;
    clearTimeout(wait);
    if (cols >= width / 2) {
      fine.stop();
      detail = undefined;
      return;
    }
    if (
      detail &&
      detail.start <= a * take.sampleRate &&
      detail.start + detail.columns * detail.hop >= b * take.sampleRate &&
      detail.hop <= ((b - a) * take.sampleRate) / (width / 2)
    )
      return;
    const pad = (b - a) / 2;
    wait = setTimeout(() => {
      fine.spectrogram(
        { samples, sampleRate: take.sampleRate },
        {
          floorDb: floor,
          transform,
          from: Math.max(0, (a - pad) * take.sampleRate),
          to: Math.min(samples.length, (b + pad) * take.sampleRate),
          maxColumns: Math.min(4096, Math.ceil(width * 2)),
        },
        (g) => (detail = g),
      );
    }, 120);
    return () => clearTimeout(wait);
  });
  $effect(() => () => fine.stop());
</script>

<div
  class="spectrograph"
  bind:this={el}
  bind:clientWidth={width}
  onwheel={zoom.wheel}
  onpointerdown={zoom.down}
  onpointermove={zoom.move}
  onpointerup={zoom.up}
  onkeydown={zoom.keys}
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
  {#if !grid || grid.ready < grid.columns}<span class="progress" role="status">Analysing {grid ? Math.round((100 * grid.ready) / grid.columns) : 0} %</span>{/if}
</div>

<style>
  .spectrograph {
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
  .progress {
    position: absolute;
    right: 8px;
    top: 6px;
    color: var(--cell-ui-ink, rgba(230, 226, 214, 0.6));
    font:
      11px/1 system-ui,
      sans-serif;
    pointer-events: none;
  }
  .spectrograph:focus-visible {
    outline: 2px solid var(--cell-ui-beam, #e6e2d6);
    outline-offset: 2px;
  }
</style>
