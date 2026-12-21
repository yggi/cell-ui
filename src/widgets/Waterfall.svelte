<!--
  A preset of the Plot (decision 002): a live tap's spectrum scrolled into an image, a row every 40 ms, or an app's
  own readings, a row each (#55); the newest on top, coloured by pitch with level as lightness (decision 003); a gap
  it cannot catch up on is marked.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Geometry } from '../web/render';
  import { waterfallSpec } from '../dsp/plot';
  import type { SpectrumSupply } from '../web/supply';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';

  interface Props {
    /** Live samples, analysed here. */
    tap?: Tap | undefined;
    /** Or an app's own readings, drawn as they come (#55): a row of the waterfall each, the curve redrawn on each. */
    supply?: SpectrumSupply | undefined;
    /** The frequencies shown, Hz: 27.5 to 16000 by default, so a view lines up with another drawn beside it. */
    lowHz?: number | undefined;
    highHz?: number | undefined;
    /** History shown, s. */
    seconds?: number | undefined;
    /** A row every this many ms. */
    rowMs?: number | undefined;
    colour?: 'pitch' | 'ramp' | undefined;
    floor?: number | undefined;
    look?: string | undefined;
    label?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
    /** The app's own marks over the view, placed by its geometry (a pitch needle the app found itself, decision 005). */
    overlay?: Snippet<[Geometry]> | undefined;
  }

  let { tap, supply, lowHz = 27.5, highHz = 16000, seconds = 8, rowMs = 40, colour = 'pitch', floor = -90, look = 'flat', label = 'Waterfall', onframe, overlay }: Props = $props();
  const spec = $derived(waterfallSpec({ seconds, rowMs, lowHz, highHz, colour, floor, look }));
</script>

<Plot {spec} sources={{ tap: supply ?? tap }} every={rowMs} {label} {onframe} {overlay} />
