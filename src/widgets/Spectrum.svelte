<!--
  A preset of the Plot (decision 002): a live tap's spectrum, or an app's own (#55), on a log frequency axis, as an area or a line coloured
  by pitch (decision 003), its peaks held and falling, folded onto one octave on request, or drawn as a wheel.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Geometry } from '../web/render';
  import { spectrumSpec } from '../dsp/plot';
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
    /** The app's own marks over the view, placed by its geometry (a pitch needle the app found itself, decision 005). */
    overlay?: Snippet<[Geometry]> | undefined;
  }

  let {
    tap,
    supply,
    lowHz = 27.5,
    highHz = 16000,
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
    overlay,
  }: Props = $props();
  const spec = $derived(spectrumSpec({ coords, mark, fold12, hold, pitch, size, lowHz, highHz, floor, look }));
</script>

<Plot {spec} sources={{ tap: supply ?? tap }} every={1000 / fps} {label} {onframe} {overlay} />
