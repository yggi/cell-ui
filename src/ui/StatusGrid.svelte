<script lang="ts">
  // Lifted from yggi/cell-universe src/ui/StatusGrid.svelte @ ade2198.
  // A status grid (cell-universe decision 174, decision 014 here): how things stand, each reading once, in fixed
  // places, as tiles in sections. A tile is its icon, its word and its reading, grey while all is well, amber to look
  // at (pulsing until seen), red to warn, on the hairline while it works or is live; a tap on it goes where it leads,
  // its quick action is beside its word, and ⋯ holds every action and the way to it. The ids named `large` draw their
  // reading large with its level as a bar. Icons are the caller's (`glyph`), so the grid draws any.
  import type { Snippet } from 'svelte';
  import Glyph from './Glyph.svelte';
  import Hairline from './Hairline.svelte';
  import Popover from './Popover.svelte';
  import type { StatusAction, StatusItem } from './types';

  let {
    items,
    large = [],
    groups = [],
    glyph,
    words = {},
  }: {
    items: readonly StatusItem[];
    /** The ids drawn large, their reading a figure and their level a bar. */
    large?: readonly string[] | undefined;
    /** The sections, in order, each its id and title; a tile of no section listed stands in a last one with no title. */
    groups?: readonly { readonly id: string; readonly title: string }[] | undefined;
    /** Draws an icon by its name. */
    glyph?: Snippet<[string]> | undefined;
    /** The ⋯ menu's name and its first item's, for a tile by its label. */
    words?: { readonly more?: (label: string) => string; readonly open?: (label: string) => string } | undefined;
  } = $props();
  const more = (l: string) => words.more?.(l) ?? `More for ${l}`;
  const opening = (l: string) => words.open?.(l) ?? `Open ${l}`;

  const sections = $derived.by(() => {
    const ids = new Set(groups.map((g) => g.id));
    const out = groups.map((g) => ({ ...g, items: items.filter((i) => i.group === g.id) }));
    const rest = items.filter((i) => !i.group || !ids.has(i.group));
    return [...out, { id: '', title: '', items: rest }].filter((s) => s.items.length);
  });
  // large tiles first in their section, in the order named
  const ordered = (list: readonly StatusItem[]) => [...large.flatMap((id) => list.filter((i) => i.id === id)), ...list.filter((i) => !large.includes(i.id))];
  let menus = $state<Record<string, boolean>>({});
  const run = (i: StatusItem, a: StatusAction) => {
    menus[i.id] = false;
    void a.run?.();
  };
</script>

{#snippet icon(name: string | undefined, size = '1em')}
  {#if name}{#if glyph}{@render glyph(name)}{:else}<Glyph shape={name} {size} />{/if}{/if}
{/snippet}

{#snippet face(i: StatusItem)}
  <span class="word">{@render icon(i.icon)}<span class="cell-ui-caps">{i.label}</span></span>
  <span class="reading">
    <b>{i.value ?? ''}</b>{#if i.unit && large.includes(i.id)}<span class="unit">{i.unit}</span>{/if}
  </span>
  {#if large.includes(i.id) && i.level !== undefined}<span class="bar"><span style:width="{Math.round(Math.max(0, Math.min(1, i.level)) * 100)}%"></span></span>{/if}
  {#if i.detail}<span class="detail">{i.detail}</span>{/if}
{/snippet}

<div class="cell-ui-status">
  {#each sections as s (s.id)}
    <section class="section" aria-label={s.title || undefined}>
      {#if s.title}<h3 class="cell-ui-caps title">{s.title}</h3>{/if}
      <div class="tiles">
        {#each ordered(s.items) as i (i.id)}
          {@const name = `${i.label}: ${i.says}`}
          {@const quick = i.actions?.[0]}
          <div class="tile {i.tone}" class:seen={i.seen} class:large={large.includes(i.id)} class:moment={!!i.moment} title={i.moment}>
            {#if i.href}
              <a class="go" href={i.href} title={i.says} aria-label={name}>{@render face(i)}</a>
            {:else if i.open}
              <button type="button" class="go" title={i.says} aria-label={name} onclick={i.open}>{@render face(i)}</button>
            {:else}
              <span class="go" title={i.says} role="img" aria-label={name}>{@render face(i)}</span>
            {/if}
            <span class="acts">
              {#if quick}
                {#if quick.href}
                  <a class="act" href={quick.href} title={quick.label} aria-label={quick.label}>{@render icon(quick.icon ?? 'chevron', '0.95em')}</a>
                {:else}
                  <button type="button" class="act" title={quick.label} aria-label={quick.label} onclick={() => run(i, quick)}>
                    {@render icon(quick.icon ?? 'chevron', '0.95em')}
                  </button>
                {/if}
              {/if}
              {#if i.actions?.length || i.href || i.open}
                <Popover label={more(i.label)} class="act" width="14rem" bind:open={() => !!menus[i.id], (v) => (menus[i.id] = v)}>
                  {#snippet button()}<span class="dots" aria-hidden="true">⋯</span>{/snippet}
                  <div class="menu" role="menu">
                    {#if i.href}<a role="menuitem" href={i.href} onclick={() => (menus[i.id] = false)}>{opening(i.label)}</a>
                    {:else if i.open}<button type="button" role="menuitem" onclick={() => ((menus[i.id] = false), i.open?.())}>{opening(i.label)}</button>{/if}
                    {#each i.actions ?? [] as a (a.label)}
                      {#if a.href}<a role="menuitem" href={a.href} onclick={() => (menus[i.id] = false)}>{@render icon(a.icon)}{a.label}</a>
                      {:else}<button type="button" role="menuitem" onclick={() => run(i, a)}>{@render icon(a.icon)}{a.label}</button>{/if}
                    {/each}
                  </div>
                </Popover>
              {/if}
            </span>
            {#if i.moment}<Hairline intensity="bright" />
            {:else if i.busy}<Hairline motion="rotating" />
            {:else if i.tone === 'live'}<Hairline motion="throbbing" beat={i.beat ?? 500} />{/if}
          </div>
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .cell-ui-status {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .section {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .title {
    margin: 0;
    font-size: 0.6rem;
    color: var(--cell-ui-soft);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.75rem, 1fr));
    gap: 3px;
  }
  .tile {
    position: relative;
    min-width: 0;
  }
  /* a large tile takes two columns: a section is always two wide at least (6.75rem each) */
  .tile.large {
    grid-column: span 2;
  }
  .tile {
    border: 1px solid var(--cell-ui-line);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
  }
  .go {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 2px;
    width: 100%;
    min-height: 46px;
    margin: 0;
    padding: 0.3rem 0.5rem 0.35rem;
    border: 0;
    border-radius: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: none;
    cursor: default;
  }
  a.go,
  button.go {
    cursor: pointer;
  }
  .tile:has(a.go:hover, button.go:hover) {
    border-color: var(--cell-ui-line-strong);
  }
  .word {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    font-size: 0.6rem;
    color: var(--cell-ui-soft);
  }
  .word .cell-ui-caps {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* the reading and its line leave room for the quick action and ⋯, at the tile's foot */
  .reading,
  .detail {
    padding-right: 2.7rem;
  }
  /* a large tile's reading is its whole width: its actions stand beside its word */
  .large .reading,
  .large .detail {
    padding-right: 0;
  }
  .large .word {
    padding-right: 2.7rem;
  }
  .large .acts {
    top: 2px;
    bottom: auto;
  }
  .reading {
    display: flex;
    align-items: baseline;
    gap: 0.3rem;
    min-width: 0;
    white-space: nowrap;
  }
  b {
    flex: none;
    max-width: 100%;
    overflow: hidden;
    font: 500 0.8rem/1.25 var(--cell-ui-mono);
    text-overflow: ellipsis;
  }
  .large b {
    font: 600 1.3rem/1.1 var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
  }
  .unit,
  .detail {
    overflow: hidden;
    font: 0.66rem var(--cell-ui-mono);
    color: var(--cell-ui-soft);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar {
    display: block;
    height: 3px;
    margin: 1px 0;
    background: var(--cell-ui-line);
  }
  .bar span {
    display: block;
    height: 100%;
    background: currentColor;
  }
  .acts {
    position: absolute;
    right: 2px;
    bottom: 2px;
    display: flex;
    align-items: center;
  }
  .acts :global(.act) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.35rem;
    min-width: 0;
    height: 1.35rem;
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    opacity: 0.7;
    text-decoration: none;
  }
  .acts :global(.act:hover),
  .acts :global(.act:focus-visible),
  .acts :global(.act[aria-expanded='true']) {
    opacity: 1;
    background: var(--cell-ui-hover);
  }
  .dots {
    font-size: 0.95rem;
    line-height: 1;
  }
  .menu {
    display: flex;
    flex-direction: column;
    margin: -0.4rem;
  }
  .menu > :is(a, button) {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 32px;
    padding: 0 0.5rem;
    border: 0;
    background: none;
    color: var(--cell-ui-text);
    font-size: 0.82rem;
    text-align: left;
    text-decoration: none;
  }
  .menu > :is(a, button):hover,
  .menu > :is(a, button):focus-visible {
    background: var(--cell-ui-hover);
  }
  .off {
    color: var(--cell-ui-faint);
  }
  /* a moment: what just happened to it, on the hairline's spectrum, for as long as it is said */
  .moment {
    border-color: var(--cell-ui-line-strong);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cell-ui-text) 25%, transparent);
  }
  .off .word {
    color: var(--cell-ui-faint);
  }
  .look {
    border-color: var(--cell-ui-look);
    background: var(--cell-ui-look);
    color: var(--cell-ui-accent-ink);
    animation: pulse 1.4s ease-in-out infinite alternate;
  }
  .look .word,
  .warn .word,
  .look .unit,
  .look .detail,
  .warn .unit,
  .warn .detail {
    color: inherit;
  }
  .look.seen {
    background: var(--cell-ui-panel);
    color: var(--cell-ui-look);
    animation: none;
  }
  .warn {
    border-color: var(--cell-ui-danger);
    background: var(--cell-ui-danger);
    color: var(--cell-ui-accent-ink);
  }
  @keyframes pulse {
    to {
      background: color-mix(in srgb, var(--cell-ui-look) 35%, var(--cell-ui-panel));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .look {
      animation: none;
    }
  }
</style>
