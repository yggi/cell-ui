<!--
  A preset of the Plot (decision 002): two tuning forks driven by a tap (dsp/forks.ts), one across and one up, their
  figure kept in a phosphor (decision 003). Equal temperament never quite closes it: the readouts say the ratio the
  forks are near, how far from just, and how fast the figure turns. `mode: 'xy'` draws the tap's own left and right
  instead, the Lissajous. Lifted from yggi/quintenzirkel src/4-ink/harmonograph.js @ 5166260, its four corners.
-->
<script lang="ts">
  import { drift, forkAbove, justRatio } from '../dsp/forks';
  import { harmonographSpec, lissajousSpec } from '../dsp/plot';
  import type { Renderer } from '../web/render';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';

  interface Props {
    tap: Tap;
    /** The fork across, Hz. */
    fx: number;
    /** The fork up, Hz; or give `ratio` (and `cents`) for one tuned from `fx`. */
    fy?: number | undefined;
    /** The fork up as a ratio of the fork across, `[p, q]`. */
    ratio?: readonly [number, number] | undefined;
    /** The fork up pulled this far off `ratio`, cents. */
    cents?: number | undefined;
    /** How sharply the forks are tuned: 15 dull to 825 ringing (`qOf`). */
    q?: number | undefined;
    /** The figure's size, a multiplier. */
    gain?: number | undefined;
    /** Level the figure with a soft knee. */
    level?: boolean | undefined;
    /** The afterglow's τ, ms. */
    tau?: number | undefined;
    mode?: 'forks' | 'xy' | undefined;
    channel?: number | undefined;
    look?: string | undefined;
    bloom?: 'auto' | 'stroke' | 'css' | 'none' | undefined;
    /** The corners' readouts. */
    readouts?: boolean | undefined;
    label?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let {
    tap,
    fx,
    fy,
    ratio = [3, 2],
    cents = 0,
    q = 121,
    gain = 1,
    level = false,
    tau = 700,
    mode = 'forks',
    channel = 0,
    look = 'amber',
    bloom = 'auto',
    readouts = true,
    label = 'Harmonograph',
    onframe,
  }: Props = $props();

  const up = $derived(fy ?? forkAbove(fx, ratio, cents));
  const spec = $derived(mode === 'xy' ? lissajousSpec({ tau, gain, look }) : harmonographSpec({ fx, fy: up, q, gain, level, tau, channel, look }));
  const just = $derived(justRatio(up / fx));
  const turns = $derived(drift(fx, up, just));

  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const note = (hz: number) => {
    const m = Math.round(69 + 12 * Math.log2(hz / 440));
    return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
  };

  // Whether only the ember drives the forks, read off the renderer a frame at a time and kept only when it changes.
  let renderer: Renderer | undefined;
  let idle = $state(true);
  function frame(ms: number) {
    const quiet = renderer?.forksOf(0)?.quiet ?? true;
    if (quiet !== idle) idle = quiet;
    onframe?.(ms);
  }
</script>

<div class="harmonograph">
  <Plot {spec} sources={{ tap }} {label} {bloom} onframe={frame} onrenderer={(r) => (renderer = r)} />
  {#if readouts && mode === 'forks'}
    <p class="corner tl">X {note(fx)} &nbsp; Y {note(up)}</p>
    <p class="corner tr">{just.p}:{just.q} &nbsp; {just.cents < 0.05 ? 'exact' : turns < 0.05 ? 'still' : `drifts ${turns.toFixed(1)} Hz`}</p>
    <p class="corner bl">{just.cents.toFixed(1)} cents from just</p>
    <p class="corner br">{idle ? 'idle · ' : ''}Q {Math.round(q)}</p>
  {/if}
</div>

<style>
  .harmonograph {
    position: relative;
    width: 100%;
    height: 100%;
  }
  .corner {
    position: absolute;
    margin: 0;
    padding: 6px 8px;
    font:
      11px/1 system-ui,
      sans-serif;
    font-variant: small-caps;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    color: var(--cell-ui-ink, rgba(230, 226, 214, 0.6));
    pointer-events: none;
  }
  .tl {
    top: 0;
    left: 0;
  }
  .tr {
    top: 0;
    right: 0;
  }
  /* above the graticule's labels along the bottom */
  .bl {
    bottom: 16px;
    left: 0;
  }
  .br {
    bottom: 16px;
    right: 0;
  }
</style>
