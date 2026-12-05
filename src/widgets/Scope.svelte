<!-- A preset of the Plot (decision 002): a live tap's wave, triggered on a rising edge, its afterglow fading by τ. -->
<script lang="ts">
  import { scopeSpec } from '../dsp/plot';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';

  interface Props {
    tap: Tap;
    /** How long the screen is, ms. */
    ms?: number;
    triggered?: boolean;
    /** The afterglow's τ, ms; 0 for none. */
    tau?: number;
    channel?: number;
    look?: string;
    /** Frames a second, at most. */
    fps?: number;
    label?: string;
    onframe?: (ms: number) => void;
  }

  let { tap, ms = 10, triggered = true, tau = 120, channel = 0, look = 'amber', fps = 30, label = 'Oscilloscope', onframe }: Props = $props();
  const spec = $derived(scopeSpec({ ms, triggered, tau, channel, look }));
</script>

<Plot {spec} sources={{ tap }} every={1000 / fps} {label} {onframe} />
