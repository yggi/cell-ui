<!--
  Decision 002's one view: a spec (plain data) and the sources it names, drawn by the renderer on a canvas each
  frame of the one loop (decision 004), under a graticule and glass on the compositor (decision 003). A layer the
  frame cannot draw shows why, never a blank.
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { INNER, project, ticksOf } from '../dsp/axis';
  import type { PlotSpec } from '../dsp/plot';
  import { fitCanvas, onThemeChange, resolveTokens } from '../web/canvas';
  import { onFrames, onScreen } from '../web/frames';
  import { Renderer, type Geometry, type Source } from '../web/render';
  import { EDIT_TOKENS, lookOf } from '../web/tokens';

  interface Props {
    spec: PlotSpec;
    sources: Record<string, Source>;
    /** Redrawn every frame of the loop at most this often (ms); `live: false` redraws only when a prop changes. */
    every?: number | undefined;
    live?: boolean | undefined;
    /** What a screen reader hears for the picture. */
    label: string;
    /** Anything an app lays over the picture (handles, a selection), given the frame's geometry in CSS pixels. */
    overlay?: Snippet<[Geometry]> | undefined;
    /** Called with each frame's drawing time, ms: what the demo shows under a view. */
    onframe?: ((ms: number) => void) | undefined;
    /**
     * Who blooms the beam where the look glows (decision 003): the renderer's passes (`stroke`), the compositor's
     * glow round the canvas (`css`), none, or `auto`: 30 frames each way on mount, keeping the one cheaper on the main thread.
     */
    bloom?: 'auto' | 'stroke' | 'css' | 'none' | undefined;
    /** Gives the renderer, for a readout of what it keeps (the harmonograph's forks). */
    onrenderer?: ((r: Renderer) => void) | undefined;
  }

  let { spec, sources, every = 0, live = true, label, overlay, onframe, bloom = 'auto', onrenderer }: Props = $props();

  let root: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  /** The bloom drawn: what `bloom` asks, `auto` settling on one after its trial. */
  let chosen = $state<'stroke' | 'css' | 'none'>('stroke');
  // `auto`'s trial: frames drawn each way and their total time, stroke first.
  const trial = { frames: 0, stroke: 0, css: 0 };
  let trying = false;
  let box = $state.raw({ width: 0, height: 0 });

  const renderer = $derived(new Renderer(spec));
  const look = $derived(lookOf(spec.look));
  // The look's values for what an overlay's edit layers draw (decision 005), under a second name, so a token an app
  // maps still wins: `var(--cell-ui-shade, var(--cell-ui-look-shade))`.
  const editDefaults = $derived(EDIT_TOKENS.map((t) => `${t.replace('--cell-ui-', '--cell-ui-look-')}: ${look.tokens[t]}`).join('; '));
  const geometry = $derived(renderer.geometry(box.width, box.height, 1));
  const cartesian = $derived(spec.frame.projection === 'cartesian');
  const xTicks = $derived(box.width ? ticksOf(geometry.x, cartesian ? { px: geometry.box.w, along: 'x' } : undefined) : []);
  const yTicks = $derived(box.height ? ticksOf(geometry.y, cartesian ? { px: geometry.box.h, along: 'y' } : undefined) : []);
  // The y labels' inset, CSS px: clear of an edit layer's handle resting at the left edge (16 px to grab, 32 on a
  // coarse pointer, centred on the edge) when there is an overlay, 3 otherwise (#30).
  const inset = $derived(overlay ? 20 : 3);
  // A polar frame's graticule: a ring at each of y's ticks, a spoke at each of x's, in CSS pixels.
  const polar = $derived(spec.frame.projection === 'polar' && box.width ? { cx: box.width / 2, cy: box.height / 2, R: Math.min(box.width, box.height) / 2 } : undefined);
  const at = (fx: number, fy: number) => project('polar', { x: 0, y: 0, w: box.width, h: box.height }, fx, fy);

  // What the frame callback reads: plain variables, written by effects, never a $derived read inside a frame (decision 004).
  let current: Renderer;
  let currentSources: Record<string, Source> = {};
  let tokens: ReturnType<typeof resolveTokens>;
  let rung = 0;

  $effect(() => {
    onrenderer?.(renderer);
  });

  $effect(() => {
    const glows = lookOf(spec.look).glow && live;
    trying = bloom === 'auto' && glows;
    trial.frames = trial.stroke = trial.css = 0;
    chosen = !glows ? 'stroke' : bloom === 'auto' ? 'stroke' : bloom;
  });

  $effect(() => {
    current = renderer;
    currentSources = sources;
    tokens = resolveTokens(root, spec.look);
    if (!live) draw(0, 0);
  });

  function draw(dt: number, r: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx || !current) return;
    const t0 = performance.now();
    const fitted = fitCanvas(canvas, r >= 2 ? 1 : 2);
    if (r !== rung) {
      rung = r;
      root.dataset.rung = String(r);
    }
    ctx.globalCompositeOperation = 'source-over';
    const mode = chosen;
    current.draw(ctx, { ...fitted, dt, sources: currentSources, tokens, rung: r, bloom: mode });
    const ms = performance.now() - t0;
    if (trying) {
      trial[mode === 'css' ? 'css' : 'stroke'] += ms;
      trial.frames++;
      if (trial.frames === 30) chosen = 'css';
      else if (trial.frames === 60) ((trying = false), (chosen = trial.css < trial.stroke ? 'css' : 'stroke'));
    }
    onframe?.(ms);
  }

  onMount(() => {
    const seen = onScreen(root);
    const resize = new ResizeObserver(() => {
      box = { width: canvas.clientWidth, height: canvas.clientHeight };
      if (!live) draw(0, rung);
    });
    resize.observe(canvas);
    const theme = onThemeChange(() => (tokens = resolveTokens(root, spec.look)));
    const stop = live
      ? onFrames(
          (_t, dt, r) => seen.visible() && draw(dt, r),
          () => every,
        )
      : () => {};
    return () => {
      stop();
      theme();
      resize.disconnect();
      seen.stop();
    };
  });
</script>

<div class="cell-ui-plot" class:glass={look.glass} data-look={spec.look} data-bloom={chosen} style={editDefaults} bind:this={root} role="img" aria-label={label}>
  {#if cartesian}
    <svg class="graticule" aria-hidden="true">
      {#each xTicks as tick (tick.at)}
        <line x1="{tick.at * 100}%" x2="{tick.at * 100}%" y1="0" y2="100%" class:major={tick.major} />
        {#if tick.label && tick.at > 0.04 && tick.at < 0.97}<text x="{tick.at * 100}%" y="100%" dx="3" dy="-4">{tick.label}</text>{/if}
      {/each}
      {#each yTicks as tick (tick.at)}
        <line y1="{(1 - tick.at) * 100}%" y2="{(1 - tick.at) * 100}%" x1="0" x2="100%" class:major={tick.major} />
        {#if tick.label && tick.at > 0.08 && tick.at < 0.97}<text y="{(1 - tick.at) * 100}%" x={inset} dy="-3">{tick.label}</text>{/if}
      {/each}
    </svg>
  {/if}
  {#if polar}
    <svg class="graticule" aria-hidden="true">
      {#each yTicks as tick (tick.at)}
        <circle cx={polar.cx} cy={polar.cy} r={polar.R * (INNER + (1 - INNER) * tick.at)} class:major={tick.major} />
        {#if tick.at > 0.08}<text x={polar.cx + 3} y={polar.cy - polar.R * (INNER + (1 - INNER) * tick.at) - 3}>{tick.label}</text>{/if}
      {/each}
      {#each xTicks as tick (tick.at)}
        {@const [x0, y0] = at(tick.at, 0)}
        {@const [x1, y1] = at(tick.at, 1)}
        <line {x1} {y1} x2={x0} y2={y0} class:major={tick.major} />
        {@const [lx, ly] = at(tick.at, 0.94)}
        <text x={lx} y={ly} text-anchor="middle" dy="4">{tick.label}</text>
      {/each}
    </svg>
  {/if}
  <canvas bind:this={canvas} class:bloom={chosen === 'css'} style:mix-blend-mode={look.blend}></canvas>
  {#if renderer.refusals.length}
    <ul class="refused">
      {#each renderer.refusals as r (r.layer)}
        <li>layer {r.layer + 1}: {r.why}</li>
      {/each}
    </ul>
  {/if}
  {#if overlay && box.width}
    <div class="overlay">{@render overlay(geometry)}</div>
  {/if}
</div>

<style>
  .cell-ui-plot {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 40px;
    overflow: hidden;
    background: var(--cell-ui-face, #0a0b0d);
    border-radius: 4px;
    contain: strict;
    isolation: isolate;
  }
  canvas,
  .graticule,
  .overlay {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  /* The CSS bloom: the compositor's glow round what the canvas drew, no second canvas and no copy a frame. */
  canvas.bloom {
    filter: drop-shadow(0 0 calc(var(--cell-ui-bloom, 6) * 0.5px) var(--cell-ui-beam, #e6e2d6));
  }
  :global(.cell-ui-plot[data-rung='3']) canvas.bloom,
  :global(.cell-ui-plot[data-rung='4']) canvas.bloom {
    filter: none;
  }
  .graticule {
    pointer-events: none;
    font:
      10px/1 system-ui,
      sans-serif;
  }
  .graticule circle {
    fill: none;
    stroke: var(--cell-ui-grid, rgba(230, 226, 214, 0.08));
    stroke-width: 1;
  }
  .graticule line {
    stroke: var(--cell-ui-grid, rgba(230, 226, 214, 0.08));
    stroke-width: 1;
  }
  .graticule circle.major,
  .graticule line.major {
    stroke-width: 1.5;
  }
  .graticule text {
    fill: var(--cell-ui-ink, rgba(230, 226, 214, 0.6));
  }
  /* The glass: a sheen lit from the lamp and a vignette, on the compositor; off from the ladder's third rung. */
  .glass::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(120% 90% at var(--cell-ui-lamp, 30% 0%), var(--cell-ui-glass, rgba(255, 255, 255, 0.05)), transparent 60%),
      radial-gradient(140% 120% at 50% 50%, transparent 55%, rgba(0, 0, 0, 0.45));
  }
  :global(.cell-ui-plot[data-rung='3'])::after,
  :global(.cell-ui-plot[data-rung='4'])::after {
    display: none;
  }
  .refused {
    position: absolute;
    inset: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--cell-ui-warn, #ffb224);
    font:
      12px/1.4 system-ui,
      sans-serif;
  }
</style>
