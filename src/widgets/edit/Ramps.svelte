<!--
  An edit layer (decision 005), drawn only: a ramp up at a region's start and down at its end (a sample's fades), the
  part a ramp takes away shaded. Given the view's geometry by a widget's `overlay`; every value in the axis's unit.
  Its lengths are set by the app's own controls. Lifted from yggi/cell-universe src/app/TrimLayer.svelte @ f39d5b3,
  its fades.
-->
<script lang="ts">
  import { fraction } from '../../dsp/axis';
  import type { Geometry } from '../../web/render';
  import { placeOf } from './handle';

  interface Props {
    g: Geometry;
    from: number;
    to: number;
    /** How long the ramp up at `from` is, in the axis's unit. */
    rampIn?: number | undefined;
    /** How long the ramp down to `to` is. */
    rampOut?: number | undefined;
  }

  let { g, from, to, rampIn = 0, rampOut = 0 }: Props = $props();

  const px = (v: number) => placeOf(g, fraction(g.x, v)).px;
</script>

<div class="cell-ui-edit" aria-hidden="true">
  {#if rampIn > 0}<i class="ramp up" style:left="{px(from)}px" style:width="{px(Math.min(to, from + rampIn)) - px(from)}px"></i>{/if}
  {#if rampOut > 0}<i class="ramp down" style:left="{px(Math.max(from, to - rampOut))}px" style:width="{px(to) - px(Math.max(from, to - rampOut))}px"></i>{/if}
</div>

<style>
  .cell-ui-edit {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .ramp {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--cell-ui-shade, var(--cell-ui-look-shade, rgba(10, 11, 13, 0.72)));
    opacity: 0.7;
  }
  .up {
    clip-path: polygon(0 0, 100% 0, 0 100%);
  }
  .down {
    clip-path: polygon(0 0, 100% 0, 100% 100%);
  }
</style>
