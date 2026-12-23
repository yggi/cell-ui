<script lang="ts">
  /**
   * A module on a front panel (decision 021): a face under its name, its own colour at its edge; `pinned` where it is
   * always there (what the keys play), else `onclose` takes it off the panel; `lit` lights its light while what it
   * plays passes, its tint the light's colour; left out, it has no light.
   */
  import type { Snippet } from 'svelte';

  interface Props {
    name: string;
    /** What it is, beside its name (instrument, processor). */
    kind?: string | undefined;
    /** Its own colour, at its edge. */
    tint?: string | undefined;
    /** Always on the panel: what the keys play. */
    pinned?: boolean | undefined;
    /** Taken off the panel. */
    onclose?: (() => void) | undefined;
    /** Its activity light: lit while what it plays passes; left out, no light. */
    lit?: boolean | undefined;
    children: Snippet;
  }

  let { name, kind, tint, pinned = false, onclose, lit, children }: Props = $props();
</script>

<div class="module" class:pinned style:--tint={tint} role="group" aria-label={name}>
  <div class="head">
    {#if lit !== undefined}<span class="light" class:on={lit} data-lit={lit || undefined} aria-hidden="true"></span>{/if}
    <span class="name">{name}</span>
    {#if kind}<span class="kind">{kind}</span>{/if}
    {#if !pinned && onclose}<button type="button" class="close" aria-label="Take {name} off the panel" onclick={onclose}>✕</button>{/if}
  </div>
  <div class="face">{@render children()}</div>
</div>

<style>
  .module {
    display: grid;
    gap: 0.35rem;
    align-content: start;
    padding: 0.45rem 0.7rem 0.6rem;
    border: 1px solid var(--cell-ui-line);
    border-left: 3px solid var(--tint, var(--cell-ui-accent));
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    min-width: 0;
  }
  .head {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  .light {
    flex: none;
    align-self: center;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--cell-ui-line);
  }
  .light.on {
    background: var(--tint, var(--cell-ui-accent));
    box-shadow: 0 0 6px var(--tint, var(--cell-ui-accent));
  }
  .name {
    font-weight: 600;
  }
  .kind {
    color: var(--cell-ui-soft);
    font-size: 0.8em;
  }
  .close {
    margin-left: auto;
    background: none;
    border: 0;
    color: var(--cell-ui-soft);
    cursor: pointer;
  }
  .face {
    display: flex;
    flex-wrap: wrap;
    gap: 0.9rem;
    align-items: flex-start;
  }
</style>
