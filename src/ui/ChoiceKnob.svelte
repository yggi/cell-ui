<script lang="ts" generics="V extends string">
  /**
   * One of a few, chosen by turning a knob (decision 023): its stops ticked around it, the chosen one's word its reading,
   * a key a stop. A choice a hand or a controller turns through (an arpeggiator's order), where `Segmented` and `Choice`
   * are pressed.
   */
  import Knob from './Knob.svelte';
  import type { ChoiceOption } from './types';

  interface Props {
    label: string;
    options: readonly ChoiceOption<V>[];
    value: V;
    /** Its own colour, in place of the accent. */
    tint?: string | undefined;
    onchange: (v: V) => void;
    onpress?: (() => void) | undefined;
    onlift?: (() => void) | undefined;
  }

  let { label, options, value, tint, onchange, onpress, onlift }: Props = $props();

  const at = $derived(
    Math.max(
      0,
      options.findIndex((o) => o.value === value),
    ),
  );
  const last = $derived(Math.max(1, options.length - 1));
</script>

<Knob
  value={at / last}
  {label}
  readout={options[at]?.label}
  stops={Math.max(2, options.length)}
  rest={0}
  {tint}
  {onpress}
  {onlift}
  onmove={(x) => {
    const o = options[Math.round(x * last)];
    if (o && o.value !== value) onchange(o.value);
  }}
/>
