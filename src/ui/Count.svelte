<script lang="ts">
  // Lifted from yggi/cell-universe src/ui/Count.svelte @ d3fd386.
  // A count in a bubble (cell-universe decision 107): how many wait, how many changed; `hot` where it wants looking at, nothing at 0
  // unless `zero` says to show it, `max` and a + past it.
  let { n, hot = false, max = Infinity, zero = false, title }: { n: number | string; hot?: boolean; max?: number; zero?: boolean; title?: string } = $props();
  const shown = $derived(typeof n === 'number' && n > max ? `${max}+` : n);
</script>

{#if zero || (n !== 0 && n !== '')}<span class="cell-ui-count" class:hot {title}>{shown}</span>{/if}
