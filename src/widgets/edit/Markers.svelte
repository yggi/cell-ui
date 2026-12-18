<!--
  An edit layer (decision 005): markers along a view's x axis (a sample's cuts, loop or cue points), each dragged or
  stepped by the arrows (1 % of the view, Shift 10 %), Delete removing it; while `placing`, a tap places one. Given the
  view's geometry by a widget's `overlay`; every value in the axis's unit, the app's to keep. Lifted from
  yggi/cell-universe src/app/TrimLayer.svelte @ f39d5b3, its cuts.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { fraction } from '../../dsp/axis';
  import { markerMoved, markerPlaced, markerRemoved } from '../../dsp/edit';
  import type { Geometry } from '../../web/render';
  import { endsOf, handle, placeOf, valueUnder } from './handle';

  interface Props {
    g: Geometry;
    at: readonly number[];
    /** Where markers may go, in the axis's unit; a marker is placed only strictly inside. Unbounded by default. */
    bounds?: readonly [number, number] | undefined;
    /** A tap anywhere places a marker, and the view does not pan. */
    placing?: boolean | undefined;
    onchange?: ((at: number[]) => void) | undefined;
    /** Markers drawn, not handled. */
    passive?: boolean | undefined;
    label?: string | undefined;
    format?: ((v: number) => string) | undefined;
  }

  let { g, at, bounds = [-Infinity, Infinity], placing = false, onchange, passive = false, label = 'Marker', format = (v) => v.toFixed(3) }: Props = $props();

  let layer: HTMLDivElement;
  const handles: HTMLElement[] = $state([]);
  const shown = $derived(at.map((v) => placeOf(g, fraction(g.x, v))));

  async function focusOn(i: number) {
    await tick();
    handles[i]?.focus({ preventScroll: true });
  }

  // The marker held by a pointer: one at a time, kept here so a re-render while dragging never drops it, and moved
  // with the marker when a drag carries it past another.
  let held: number | undefined;
  const ends = () => endsOf(g, bounds);
  const steps = handle({ layer: () => layer, g: () => g, value: () => at[held ?? 0]!, set: (v) => moveTo(v), ends });

  function moveTo(v: number) {
    if (held === undefined) return;
    const moved = markerMoved(at, held, v, bounds);
    onchange?.(moved.at);
    if (moved.index !== held) void focusOn(moved.index);
    held = moved.index;
  }

  function down(i: number, e: PointerEvent) {
    held = i;
    steps.down(e);
  }
  function move(e: PointerEvent) {
    if (held !== undefined) steps.move(e);
  }
  function up() {
    steps.up();
    held = undefined;
  }
  function key(i: number, e: KeyboardEvent) {
    held = i;
    const stepped = steps.key(e);
    held = undefined;
    if (stepped || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
    e.preventDefault();
    e.stopPropagation();
    onchange?.(markerRemoved(at, i));
    void focusOn(Math.min(i, at.length - 2));
  }

  function place(e: PointerEvent) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const placed = markerPlaced(at, valueUnder(layer, g, e), bounds);
    if (placed) onchange?.(placed);
  }
</script>

<div class="cell-ui-edit" bind:this={layer}>
  {#if placing && !passive}
    <!-- svelte-ignore a11y_no_static_element_interactions (a pointer's shortcut: each marker is a slider, and the app's control places one by keyboard) -->
    <div class="placing" data-handle onpointerdown={place}></div>
  {/if}
  {#each shown as p, i (i)}
    {#if p.shown}
      {#if passive}
        <i class="line" style:left="{p.px}px"></i>
      {:else}
        <div
          class="handle"
          style:left="{p.px}px"
          bind:this={handles[i]}
          data-handle
          role="slider"
          tabindex="0"
          aria-label="{label} {i + 1} of {at.length}"
          aria-valuemin={endsOf(g, bounds)[0]}
          aria-valuemax={endsOf(g, bounds)[1]}
          aria-valuenow={at[i]}
          aria-valuetext={format(at[i]!)}
          aria-keyshortcuts="Delete"
          onpointerdown={(e) => down(i, e)}
          onpointermove={move}
          onpointerup={up}
          onpointercancel={up}
          onkeydown={(e) => key(i, e)}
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
  .placing {
    position: absolute;
    inset: 0;
    cursor: crosshair;
    pointer-events: auto;
  }
  .line,
  .handle::after {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--cell-ui-marker, var(--cell-ui-look-marker, #5ec8e6));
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
