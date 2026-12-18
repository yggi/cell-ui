<!--
  A preset of the Plot (decision 002): a live tap's spectrum scrolled into an image, a row every 40 ms, the newest
  on top, coloured by pitch with level as lightness (decision 003); a gap it cannot catch up on is marked.
-->
<script lang="ts">
  import { waterfallSpec } from '../dsp/plot';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';

  interface Props {
    tap: Tap;
    /** History shown, s. */
    seconds?: number | undefined;
    /** A row every this many ms. */
    rowMs?: number | undefined;
    colour?: 'pitch' | 'ramp' | undefined;
    floor?: number | undefined;
    look?: string | undefined;
    label?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let { tap, seconds = 8, rowMs = 40, colour = 'pitch', floor = -90, look = 'flat', label = 'Waterfall', onframe }: Props = $props();
  const spec = $derived(waterfallSpec({ seconds, rowMs, colour, floor, look }));
</script>

<Plot {spec} sources={{ tap }} every={rowMs} {label} {onframe} />
