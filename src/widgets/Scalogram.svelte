<!--
  A preset of the Plot (decision 002): a take's scalogram, the magnitude of a Morlet wavelet transform over time and
  scale (yggi/cell-ui#9, `dsp/cwt.ts`), computed in the analysis worker and drawn as the Spectrograph draws, on the
  same bands; zoomed and panned as Waveform is, so the three share one `view`.
-->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import Spectrograph from './Spectrograph.svelte';

  type Props = Omit<ComponentProps<typeof Spectrograph>, 'transform'>;
  let { view = $bindable(), label = 'Scalogram', ...rest }: Props = $props();
</script>

<Spectrograph bind:view {label} {...rest} transform="wavelet" />
