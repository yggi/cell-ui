<script lang="ts">
  // Lifted from yggi/cell-universe src/ui/Delta.svelte @ d3fd386.
  import type { DeltaRow } from './types';
  // What a keep would change, before it is kept (cell-universe decision 111, now cell-ui's ui
  // layer, decision 009): a row a thing, what it was struck through, an arrow, what it becomes; `act` draws what a row offers beside it
  // (put it back). Lifted out of the sample editor's recipe changes, which it now draws too.
  import type { Snippet } from 'svelte';

  let {
    rows,
    label,
    act,
  }: {
    rows: readonly DeltaRow[];
    /** What the list is, for a reader. */
    label: string;
    act?: Snippet<[DeltaRow]> | undefined;
  } = $props();
</script>

<table class="delta" aria-label={label}>
  <tbody>
    {#each rows as r (r.key)}
      <tr>
        <th scope="row">{r.label}</th>
        <td class="was"><span class="sr">was </span>{r.from}</td>
        <td class="arrow" aria-hidden="true">→</td>
        <td class="now"><span class="sr">now </span>{r.to}</td>
        {#if act}<td>{@render act(r)}</td>{/if}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  .delta {
    border-collapse: collapse;
    font-size: 0.8rem;
  }
  th {
    text-align: left;
    font-weight: 600;
    padding: 0 0.8rem 0 0;
    white-space: nowrap;
    vertical-align: top;
  }
  td {
    padding: 0.05rem 0.25rem;
    vertical-align: top;
    font-variant-numeric: tabular-nums;
  }
  .was {
    color: var(--cell-ui-faint);
    text-decoration: line-through;
  }
  .now {
    color: var(--cell-ui-text);
    font-weight: 600;
  }
  .arrow {
    color: var(--cell-ui-faint);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
