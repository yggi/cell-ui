<!--
  An edit layer (decision 005): a region along a view's x axis, what lies outside it shaded, its two edges dragged or
  stepped by the arrows (1 % of the view, Shift 10 %), Home and End to its bounds. Given the view's geometry by a
  widget's `overlay`; every value in the axis's unit, the app's to keep. Lifted from yggi/cell-universe
  src/app/TrimLayer.svelte @ f39d5b3, its region.
-->
<script lang="ts">
  import { fraction } from '../../dsp/axis';
  import { edgeMoved } from '../../dsp/edit';
  import type { Geometry } from '../../web/render';
  import { endsOf, handle, placeOf } from './handle';

  interface Props {
    g: Geometry;
    from: number;
    to: number;
    /** Where the edges may go, in the axis's unit; unbounded by default. */
    bounds?: readonly [number, number] | undefined;
    onchange?: ((from: number, to: number) => void) | undefined;
    /** Edges drawn, not handled: a second view of the same region. */
    passive?: boolean | undefined;
    label?: string | undefined;
    format?: ((v: number) => string) | undefined;
  }

  let { g, from, to, bounds = [-Infinity, Infinity], onchange, passive = false, label = 'Region', format = (v) => v.toFixed(3) }: Props = $props();

  let layer: HTMLDivElement;
  const a = $derived(placeOf(g, fraction(g.x, from)));
  const b = $derived(placeOf(g, fraction(g.x, to)));
  const clampPx = (px: number) => Math.min(g.box.x + g.box.w, Math.max(g.box.x, px));
  const edges = [0, 1].map((edge) =>
    handle({
      layer: () => layer,
      g: () => g,
      value: () => (edge === 0 ? from : to),
      set: (v) => onchange?.(...edgeMoved([from, to], edge as 0 | 1, v, bounds)),
      ends: () => endsOf(g, bounds),
    }),
  );
</script>

<div class="cell-ui-edit" bind:this={layer}>
  <div class="shade" style:left="{g.box.x}px" style:width="{clampPx(a.px) - g.box.x}px"></div>
  <div class="shade" style:left="{clampPx(b.px)}px" style:right="0"></div>
  {#each [a, b] as at, edge (edge)}
    {#if at.shown}
      {#if passive}
        <i class="line" style:left="{at.px}px"></i>
      {:else}
        {@const h = edges[edge]!}
        <div
          class="handle"
          style:left="{at.px}px"
          data-handle
          role="slider"
          tabindex="0"
          aria-label="{label}: {edge === 0 ? 'start' : 'end'}"
          aria-valuemin={edge === 0 ? endsOf(g, bounds)[0] : from}
          aria-valuemax={edge === 0 ? to : endsOf(g, bounds)[1]}
          aria-valuenow={edge === 0 ? from : to}
          aria-valuetext={format(edge === 0 ? from : to)}
          onpointerdown={h.down}
          onpointermove={h.move}
          onpointerup={h.up}
          onpointercancel={h.up}
          onkeydown={h.key}
        ></div>
      {/if}
    {/if}
  {/each}
</div>

<style>
  .cell-ui-edit {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .shade {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--cell-ui-shade, var(--cell-ui-look-shade, rgba(10, 11, 13, 0.72)));
  }
  .line,
  .handle::after {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--cell-ui-handle, var(--cell-ui-look-handle, #e6e2d6));
  }
  .line {
    margin-left: -1px;
    opacity: 0.8;
  }
  /* 16 CSS px to grab, 32 on a coarse pointer (yggi/cell-ui#25). */
  .handle {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 16px;
    margin-left: -8px;
    cursor: ew-resize;
    touch-action: none;
    pointer-events: auto;
    outline: none;
  }
  .handle::after {
    content: '';
    left: 7px;
  }
  .handle:focus-visible::after {
    width: 4px;
    left: 6px;
    box-shadow: 0 0 0 2px var(--cell-ui-face, #0a0b0d);
  }
  @media (pointer: coarse) {
    .handle {
      width: 32px;
      margin-left: -16px;
    }
    .handle::after {
      left: 15px;
    }
    .handle:focus-visible::after {
      left: 14px;
    }
  }
</style>
