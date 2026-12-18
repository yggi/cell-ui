<script lang="ts">
  // Pads to strike (decision 011): the keys' surface laid out as a grid. Adapted from yggi/cell-universe
  // src/ui/Pads.svelte @ d3fd386 (its decisions 118 and 179) and yggi/webmidi src/ui/panels/Pads.svelte @ v0.18.0.
  // 1 to 64 pads, `columns` to a row (4 where unsaid, fewer for fewer pads, 8 past 16), each its note. Played as the keys
  // are: a finger each, a finger sliding strikes each pad it crosses, struck lower louder or every pad at one velocity,
  // Space or Enter on the focused one. `shown` lit faintly, what sounds (the pads held here, `sounding` from elsewhere)
  // lit full in the `tint`. Each pad is `--cell-ui-unit` square. It says what is struck and let go (`onnote`) and plays nothing.
  import { Touches, type Struck, type Strike } from '../ui/surface';
  import type { Pad } from './types';

  /** The most pads drawn. */
  const MOST = 64;

  let {
    pads,
    label,
    columns,
    shown,
    sounding,
    velocity = 'along',
    onnote,
    tint,
  }: {
    pads: readonly Pad[];
    /** What they are, for a reader: `Drums of Circuit Tracks`. */
    label: string;
    /** Pads to a row, 1 to 8. */
    columns?: number | undefined;
    /** Notes to read, lit faintly. */
    shown?: ReadonlySet<number> | undefined;
    /** Notes sounding from elsewhere, lit as the pads held here are. */
    sounding?: ReadonlySet<number> | undefined;
    /** Struck by how low on a pad (`along`), or every pad at this velocity. */
    velocity?: Strike | undefined;
    onnote?: ((e: Struck) => void) | undefined;
    /** A pad lit, as CSS takes a colour; the accent by default. */
    tint?: string | undefined;
  } = $props();

  const drawn = $derived(pads.slice(0, MOST));
  const cols = $derived(Math.max(1, Math.min(8, Math.round(columns ?? (drawn.length <= 4 ? drawn.length : drawn.length <= 16 ? 4 : 8)))));
  // the notes held here, mirrored from the surface's core
  let held = $state<ReadonlySet<number>>(new Set());
  const touches = new Touches(
    () => onnote,
    () => velocity,
    (n) => (held = n),
  );
  $effect(() => {
    void drawn;
    return touches.letGo;
  });
  const isOn = (n: number) => held.has(n) || !!sounding?.has(n);
  const face = (p: Pad) => p.label ?? String(p.note);
</script>

<svelte:window onblur={touches.letGo} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="cell-ui-pads"
  role="group"
  aria-label={label}
  style:--cols={cols}
  style:--tint={tint}
  onpointerdown={touches.pointer}
  onpointermove={touches.pointer}
  onpointerup={touches.pointer}
  onpointercancel={touches.pointer}
  onlostpointercapture={touches.pointer}
  oncontextmenu={(e) => e.preventDefault()}
>
  {#each drawn as p (p.note)}
    <button
      type="button"
      class="pad"
      class:lit={isOn(p.note)}
      class:shown={!isOn(p.note) && !!shown?.has(p.note)}
      aria-label={p.name ? `${face(p)}, ${p.name}` : face(p)}
      aria-pressed={isOn(p.note)}
      title="{face(p)}{p.name ? ` · ${p.name}` : ''} · note {p.note}"
      data-note={p.note}
      onkeydown={(e) => touches.key(e, p.note)}
      onkeyup={(e) => touches.key(e, p.note)}
      onblur={() => touches.blur(p.note)}
    >
      <span class="face">{face(p)}</span>
      {#if p.name}<span class="held">{p.name}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .cell-ui-pads {
    --lit: var(--tint, var(--cell-ui-accent, #f3f5f8));
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    display: grid;
    /* a pad's side the control unit (the ui layer's, decision 010), so a panel sizing its cells by it sizes the pads */
    grid-template-columns: repeat(var(--cols), var(--cell-ui-unit, 52px));
    gap: 8px;
  }
  .pad {
    aspect-ratio: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: flex-start;
    gap: var(--cell-ui-space-1, 0.15rem);
    min-width: 0;
    margin: 0;
    padding: var(--cell-ui-space-3, 0.4rem);
    background: var(--cell-ui-raise, #171a1f);
    border: 1px solid var(--cell-ui-line-strong, #3b414c);
    border-radius: var(--cell-ui-radius, 4px);
    color: var(--cell-ui-text, #f3f5f8);
    font-family: var(--cell-ui-sans, system-ui, sans-serif);
    text-align: left;
    cursor: pointer;
    touch-action: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
    transition: background 60ms var(--cell-ui-ease, ease-out);
  }
  .pad:hover {
    background: var(--cell-ui-hover, #1e2229);
  }
  .pad.shown {
    background: color-mix(in oklab, var(--lit) 14%, transparent);
    border-color: var(--lit);
  }
  .pad.lit {
    background: var(--lit);
    border-color: var(--lit);
    color: var(--cell-ui-accent-ink, #0a0b0d);
  }
  .pad:focus-visible {
    outline: 2px solid var(--cell-ui-focus, #4c8dff);
    outline-offset: 2px;
  }
  .face {
    font-size: 0.8rem;
    font-weight: 600;
  }
  .held {
    font-family: var(--cell-ui-mono, ui-monospace, monospace);
    font-size: 0.7rem;
    opacity: 0.75;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
