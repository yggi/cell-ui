<!--
  A preset of the Plot (decision 002): a stereo tap's left across and right up, its figure kept in a phosphor
  (decision 003): a mono signal is a diagonal, a phase shift opens it into an ellipse, two notes turn their ratio.
-->
<script lang="ts">
  import { lissajousSpec } from '../dsp/plot';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';

  interface Props {
    tap: Tap;
    /** The afterglow's τ, ms. */
    tau?: number | undefined;
    /** The figure's size, a multiplier on full scale. */
    gain?: number | undefined;
    look?: string | undefined;
    bloom?: 'auto' | 'stroke' | 'css' | 'none' | undefined;
    label?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let { tap, tau = 700, gain = 1, look = 'amber', bloom = 'auto', label = 'Lissajous figure', onframe }: Props = $props();
  const spec = $derived(lissajousSpec({ tau, gain, look }));
</script>

<div class="square"><Plot {spec} sources={{ tap }} {label} {bloom} {onframe} /></div>

<style>
  .square {
    width: 100%;
    height: 100%;
  }
</style>
