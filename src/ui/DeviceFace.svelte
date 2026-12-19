<script lang="ts" generics="P">
  /**
   * Lifted from yggi/cell-universe src/app/drivers/DeviceFace.svelte @ 37b2fc8 (its decision 047; here decision 016).
   * A device's face as it stands: a grid of areas, each idle keys (there, dimmed, sending nothing), the buttons that
   * choose what it shows, a part, or the screen line. What a part is and how it plays is the app's (`part`, given the
   * part's name and value: webmidi's panel view in cell-universe), as is the screen line (`screen`); the face knows
   * no MIDI. The choice is a bindable `value`, `onchange` told the choice left too, so an app silences what it held.
   * Laid out by CSS's grid to fit its pane, or, given a `size` in pixels, by the hub's face contract as the device
   * lays it out (`layoutFace`): a preview at the device's own size.
   */
  import type { Snippet } from 'svelte';
  import { isChoiceKey, layoutFace, partFor, type Face, type FaceChoice, type FaceKey } from './face';

  interface Props {
    face: Face<P>;
    /** The choice shown; the face's `chosen` when not given. */
    value?: string | undefined;
    onchange?: ((id: string, left: string) => void) | undefined;
    /** Draws a part by its name. */
    part: Snippet<[name: string, panel: P]>;
    /** Draws the screen line; the choice's label and title when not given. */
    screen?: Snippet<[choice: FaceChoice]> | undefined;
    /** A preview at the device's size, in CSS pixels, laid out by the contract. */
    size?: { readonly width: number; readonly height: number } | undefined;
    /** The preview's gap, in pixels. */
    gap?: number | undefined;
    /** The preview's `auto` columns: each area's width when it stands in one. */
    auto?: Readonly<Record<string, number>> | undefined;
  }

  let { face, value = $bindable(), onchange, part, screen, size, gap = 8, auto = {} }: Props = $props();

  const choice = $derived(face.choices.find((c) => c.id === (value ?? face.chosen)) ?? face.choices[0]!);
  const byId = $derived(new Map(face.choices.map((c) => [c.id, c])));
  const columns = $derived(face.columns.map((c) => (c === 'auto' ? 'auto' : `minmax(var(--cell-ui-unit), ${c}fr)`)).join(' '));
  const areas = $derived(face.areas.map((r) => `"${r}"`).join(' '));
  const placed = $derived(size ? new Map(layoutFace(face, { x: 0, y: 0, w: Math.floor(size.width), h: Math.floor(size.height) }, gap, auto).map((a) => [a.name, a])) : undefined);

  function choose(id: string): void {
    const left = choice.id;
    if (id === left) return;
    value = id;
    onchange?.(id, left);
  }
</script>

{#snippet key(k: FaceKey, tall: boolean)}
  <div class="key idle" class:tall aria-disabled="true" title="{k.label}: not reached">
    {#if k.legend}<span class="legend">{k.legend}</span>{/if}
    <span class="cap">{k.label}</span>
  </div>
{/snippet}

<div
  class="face"
  class:preview={!!size}
  style:--tint={choice.tint ?? face.look.accent ?? face.look.ink}
  style:--face={face.look.face}
  style:--key={face.look.key}
  style:--ink={face.look.ink}
  style:--edge={face.look.line}
  style:grid-template-columns={size ? undefined : columns}
  style:grid-template-areas={size ? undefined : areas}
  style:width={size ? `${size.width}px` : undefined}
  style:height={size ? `${size.height}px` : undefined}
>
  {#each Object.entries(face.cells) as [name, cell] (name)}
    {@const at = placed?.get(name)}
    {#if !placed || at}
      <div
        class="area {cell.kind}"
        style:grid-area={placed ? undefined : name}
        style:left={at ? `${at.x}px` : undefined}
        style:top={at ? `${at.y}px` : undefined}
        style:width={at ? `${at.w}px` : undefined}
        style:height={at ? `${at.h}px` : undefined}
      >
        {#if cell.kind === 'screen'}
          {#if screen}
            {@render screen(choice)}
          {:else}
            <p class="screen">
              <span class="label">{choice.label}</span>{#if choice.title}<span class="soft">{choice.title}</span>{/if}
            </p>
          {/if}
        {:else if cell.kind === 'part'}
          {@const name = partFor(cell.part, choice.id)}
          {#key name}
            {#if face.parts[name] !== undefined}{@render part(name, face.parts[name])}{/if}
          {/key}
        {:else}
          <div
            class="keys"
            style:grid-template-columns="repeat({cell.columns}, minmax({size ? 0 : 'var(--cell-ui-unit)'}, 1fr))"
            role={cell.keys.some(isChoiceKey) ? 'radiogroup' : undefined}
            aria-label={cell.keys.some(isChoiceKey) ? 'Choose' : undefined}
          >
            {#each cell.keys as k, i (i)}
              {#if isChoiceKey(k)}
                {@const c = byId.get(k.choice)}
                {#if c}
                  <button
                    type="button"
                    class="key choice"
                    class:tall={cell.tall}
                    role="radio"
                    aria-checked={c.id === choice.id}
                    style:--own={c.tint ?? face.look.accent ?? face.look.ink}
                    title={c.title ?? c.label}
                    onclick={() => choose(c.id)}
                  >
                    <span class="cap">{c.label}</span>
                  </button>
                {/if}
              {:else}
                {@render key(k, !!cell.tall)}
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .face {
    display: grid;
    gap: 0.55rem 0.4rem;
    align-items: stretch;
    /* a face of columns as wide as what they hold stands as it is, centred, not stretched to the pane */
    justify-content: center;
    padding: 0.9rem;
    border-radius: 10px;
    background: var(--face);
    color: var(--ink);
    border: 1px solid color-mix(in oklab, var(--tint) 35%, var(--edge));
    overflow-x: auto;
    /* the parts drawn on the device's face take its colours */
    --cell-ui-panel: var(--face);
    --cell-ui-raise: color-mix(in oklab, var(--face) 85%, var(--ink));
    --cell-ui-text: var(--ink);
    --cell-ui-soft: color-mix(in oklab, var(--ink) 65%, var(--face));
    --cell-ui-faint: color-mix(in oklab, var(--ink) 45%, var(--face));
    --cell-ui-line: var(--edge);
  }
  .face.preview {
    display: block;
    position: relative;
    padding: 0;
    box-sizing: content-box;
    overflow: hidden;
  }
  .preview .area {
    position: absolute;
    overflow: hidden;
  }
  .area {
    min-width: 0;
  }
  .screen {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
    align-items: baseline;
    margin: 0;
    min-height: 1.6rem;
  }
  .screen .label {
    color: var(--tint);
  }
  .soft {
    color: color-mix(in oklab, var(--ink) 60%, var(--face));
    font-size: 0.85rem;
  }
  .keys {
    display: grid;
    gap: 0.4rem;
    height: 100%;
    align-content: stretch;
  }
  .key {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.1rem;
    min-height: 44px;
    padding: 0.25rem 0.2rem;
    border: 1px solid var(--edge);
    border-radius: 6px;
    background: var(--key);
    color: var(--ink);
    font: 600 0.68rem/1.1 var(--cell-ui-sans);
    text-align: center;
  }
  .preview .key {
    min-height: 0;
  }
  .key.tall {
    min-height: var(--cell-ui-unit);
  }
  .key.idle {
    opacity: 0.55;
  }
  .legend {
    font-size: 0.6rem;
    font-weight: 500;
    opacity: 0.75;
  }
  .choice {
    cursor: pointer;
    color: color-mix(in oklab, var(--own) 70%, var(--ink));
  }
  .choice:hover {
    border-color: var(--own);
  }
  .choice[aria-checked='true'] {
    background: color-mix(in oklab, var(--own) 30%, var(--key));
    border-color: var(--own);
    color: var(--ink);
    box-shadow: 0 0 10px color-mix(in oklab, var(--own) 45%, transparent);
  }
  .choice:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 2px;
  }
</style>
