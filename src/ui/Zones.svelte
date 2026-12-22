<script lang="ts">
  /**
   * An axis cut into named zones by edges a hand drags (decision 022): a keyboard split over instruments, a spectrum
   * split into bands. What the axis shows is the app's (`children`): `Keys`, `Spectrum`, a picture of its own, laid
   * under the zones, which let every press but an edge's through to it.
   */
  import type { Snippet } from 'svelte';
  import { follow } from './pointer';
  import { slot } from './slots';
  import { edgeAt, edgeKey, type Zone } from './zones';

  interface Props {
    /** What the axis is, for a reader: each edge is named by it and the two zones it parts. */
    label: string;
    zones: readonly Zone[];
    /** Where each zone but the last ends, a share of the axis 0 … 1, ascending: one fewer than the zones. */
    edges: readonly number[];
    /** What an edge reads as: a key's name, a frequency. */
    read?: ((x: number, i: number) => string) | undefined;
    /** The narrowest a zone gets, a share of the axis; with `stops`, a zone holds one of them at least. */
    least?: number | undefined;
    /** The places an edge may stand, ascending (a keyboard's keys, `keyStops`); none, anywhere. */
    stops?: readonly number[] | undefined;
    /** Where a double press puts each edge. */
    rest?: readonly number[] | undefined;
    onpress?: ((i: number) => void) | undefined;
    /** An edge moved; none, the zones are a readout. */
    onmove?: ((i: number, x: number) => void) | undefined;
    onlift?: ((i: number) => void) | undefined;
    children?: Snippet | undefined;
  }

  let { label, zones, edges, read = (x) => `${Math.round(x * 100)} %`, least, stops, rest, onpress, onmove, onlift, children }: Props = $props();

  let field: HTMLElement | undefined = $state();
  const cuts = $derived(edges.slice(0, Math.max(0, zones.length - 1)));
  const room = $derived({ least, stops });
  const from = (i: number) => (i ? (cuts[i - 1] ?? 1) : 0);
  const to = (i: number) => cuts[i] ?? 1;
  const put = (i: number, x: number) => {
    const at = edgeAt(cuts, i, x, room);
    if (at !== cuts[i]) onmove?.(i, at);
  };

  function down(e: PointerEvent, i: number) {
    const box = field?.getBoundingClientRect();
    if (!onmove || !box?.width) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).focus();
    onpress?.(i);
    // (held where it was taken, so it doesn't jump to the pointer)
    const off = cuts[i]! - (e.clientX - box.left) / box.width;
    follow(e, { move: (ev) => put(i, (ev.clientX - box.left) / box.width + off), end: () => onlift?.(i) });
  }

  function key(e: KeyboardEvent, i: number) {
    const x = edgeKey(cuts, i, e.key, room);
    if (x === undefined || !onmove) return;
    e.preventDefault();
    if (x !== cuts[i]) onmove(i, x);
  }
</script>

<div class="zones" role="group" aria-label={label}>
  <div class="names">
    {#each zones as z, i (i)}<span style:left="{from(i) * 100}%" style:width="{(to(i) - from(i)) * 100}%" style:--tint={z.tint} title={z.name}>{z.name}</span>{/each}
  </div>
  <div class="field" bind:this={field}>
    <div class="axis">{@render children?.()}</div>
    {#each zones as z, i (i)}<i class="zone" style:left="{from(i) * 100}%" style:width="{(to(i) - from(i)) * 100}%" style:--tint={z.tint}></i>{/each}
    {#each cuts as x, i (i)}
      {#if onmove}
        <div
          class="edge"
          role="slider"
          tabindex="0"
          use:slot={() => ({ value: x, onmove: (v) => put(i, v) })}
          aria-label="{label}: {zones[i]!.name} to {zones[i + 1]!.name}"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(x * 100)}
          aria-valuetext={read(x, i)}
          style:left="{x * 100}%"
          onpointerdown={(e) => down(e, i)}
          onkeydown={(e) => key(e, i)}
          ondblclick={() => rest?.[i] !== undefined && put(i, rest[i]!)}
        >
          <b>{read(x, i)}</b>
        </div>
      {:else}<div class="edge still" style:left="{x * 100}%"><b>{read(x, i)}</b></div>{/if}
    {/each}
  </div>
</div>

<style>
  .zones {
    min-width: 0;
    font: 12px var(--cell-ui-sans);
  }
  .names {
    position: relative;
    height: 1.6em;
  }
  .names span {
    position: absolute;
    box-sizing: border-box;
    padding-left: 0.4em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
    color: var(--tint, var(--cell-ui-accent));
  }
  .field {
    position: relative;
    min-height: 3rem;
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-field);
  }
  /* (its own layers kept under the edges: a keyboard's black keys stand over its white ones) */
  .axis {
    isolation: isolate;
  }
  .zone {
    position: absolute;
    inset-block: 0;
    background: color-mix(in srgb, var(--tint, var(--cell-ui-accent)) 28%, transparent);
    box-shadow: inset 0 3px 0 var(--tint, var(--cell-ui-accent));
    pointer-events: none;
  }
  /* a line two pixels wide, taken from twelve either side of it */
  .edge {
    position: absolute;
    inset-block: 0;
    width: 24px;
    margin-left: -12px;
    background: linear-gradient(var(--cell-ui-text), var(--cell-ui-text)) center / 2px 100% no-repeat;
    cursor: ew-resize;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .edge.still {
    pointer-events: none;
  }
  .edge b {
    position: absolute;
    bottom: 5px;
    left: 50%;
    transform: translateX(-50%);
    padding: 1px 6px;
    border-radius: 9px;
    font: 600 10px var(--cell-ui-mono);
    white-space: nowrap;
    background: var(--cell-ui-text);
    color: var(--cell-ui-field);
  }
  /* (the one in hand over a neighbour's words) */
  .edge:focus {
    z-index: 1;
  }
  .edge:focus-visible {
    outline: none;
  }
  .edge:focus-visible b {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 2px;
  }
</style>
