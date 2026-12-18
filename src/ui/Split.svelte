<script lang="ts">
  // Lifted from yggi/cell-universe src/ui/Split.svelte @ e55a156.
  // Two parts side by side, each its share of the room (cell-universe decision 107), a column once either would be narrower than
  // `min`: a list beside what it shows, a form beside its preview. No breakpoint: it wraps by its own width, so it
  // stacks in a narrow pane as on a phone. The layout set's `cell-ui-split` as an element.
  import type { Snippet } from 'svelte';
  import { space, type Space } from './space';

  let {
    shares = [1, 1],
    min,
    gap = 5,
    label,
    start,
    end,
  }: {
    /** Each part's share of the room, `[3, 2]` for three fifths and two. */
    shares?: readonly [number, number] | undefined;
    min?: string | undefined;
    gap?: Space | undefined;
    label?: string | undefined;
    start: Snippet;
    end: Snippet;
  } = $props();
</script>

<div class="cell-ui-split" style:--lay-min={min} style:--lay-gap={space(gap)} aria-label={label} role={label ? 'group' : undefined}>
  <div style:--lay-share={shares[0]}>{@render start()}</div>
  <div style:--lay-share={shares[1]}>{@render end()}</div>
</div>
