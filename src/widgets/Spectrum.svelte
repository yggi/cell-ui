<!--
  A preset of the Plot (decision 002): a live tap's spectrum on a log frequency axis, as an area or a line coloured
  by pitch (decision 003), its peaks held and falling, folded onto one octave on request, or drawn as a wheel.
-->
<script lang="ts">
  import { spectrumSpec } from '../dsp/plot';
  import type { Tap } from '../web/tap';
  import Plot from './Plot.svelte';

  interface Props {
    tap: Tap;
    /** `polar` draws a wheel: frequency round, level out. */
    coords?: 'cartesian' | 'polar' | undefined;
    mark?: 'area' | 'line' | undefined;
    /** Every octave folded onto one. */
    fold12?: boolean | undefined;
    hold?: boolean | undefined;
    /** A needle at the pitch found. */
    pitch?: boolean | undefined;
    /** The transform's size, samples. */
    size?: number | undefined;
    floor?: number | undefined;
    look?: string | undefined;
    /** Frames a second, at most. */
    fps?: number | undefined;
    label?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let {
    tap,
    coords = 'cartesian',
    mark = 'area',
    fold12 = false,
    hold = true,
    pitch = false,
    size = 4096,
    floor = -90,
    look = 'amber',
    fps = 20,
    label = 'Spectrum',
    onframe,
  }: Props = $props();
  const spec = $derived(spectrumSpec({ coords, mark, fold12, hold, pitch, size, floor, look }));
</script>

<Plot {spec} sources={{ tap }} every={1000 / fps} {label} {onframe} />
