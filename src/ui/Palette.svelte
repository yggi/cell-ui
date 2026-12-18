<script lang="ts">
  // Lifted from yggi/cell-universe src/ui/Palette.svelte @ ade2198.
  import type { PaletteCommand } from './types';
  // Everything one keystroke away (cell-universe decision 023): words typed narrow it (each must appear in a command's
  // label, words or hint), the arrows and Page Up and Down move, Enter runs, Escape closes. With nothing typed: the
  // recent ones, then the commands. What is too many to list (an app's pages) the app finds itself, by `search`. At most
  // `most` are listed, the rest counted, so a keystroke over 5,000 commands stays under 8 ms (#26, decision 013).
  let {
    commands,
    recent = [],
    search,
    open = $bindable(false),
    label = 'Go to or do',
    placeholder = 'Go to or do…',
    none = 'Nothing matches.',
    keys = { move: 'move', go: 'go', close: 'close' },
    most = 50,
    more = (n: number) => `${n} more: type to narrow`,
  }: {
    commands: readonly PaletteCommand[];
    /** Shown first while nothing is typed. */
    recent?: readonly PaletteCommand[] | undefined;
    /** More found for the words typed, after the commands that match: an app's own, already narrowed and capped. */
    search?: ((words: readonly string[], hit: (c: PaletteCommand) => boolean) => readonly PaletteCommand[]) | undefined;
    open?: boolean | undefined;
    label?: string | undefined;
    placeholder?: string | undefined;
    none?: string | undefined;
    keys?: { readonly move: string; readonly go: string; readonly close: string } | undefined;
    /** The most listed at once; the rest are counted, found by typing more. */
    most?: number | undefined;
    /** What is said of the ones not listed. */
    more?: ((n: number) => string) | undefined;
  } = $props();

  const uid = $props.id();
  let dialog = $state<HTMLDialogElement>();
  let query = $state('');
  let at = $state(0);
  let list = $state<HTMLElement>();

  $effect(() => {
    if (open && dialog && !dialog.open) {
      query = '';
      at = 0;
      dialog.showModal();
    } else if (!open && dialog?.open) dialog.close();
  });

  // each command's words lowered once, not at every keystroke
  const hays = $derived(new Map(commands.map((c) => [c, `${c.label} ${c.words ?? ''} ${c.hint ?? ''}`.toLowerCase()])));
  const items = $derived.by(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [...recent, ...commands];
    const hit = (c: PaletteCommand) => {
      const hay = hays.get(c) ?? `${c.label} ${c.words ?? ''} ${c.hint ?? ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    };
    return [...commands.filter(hit), ...(search?.(words, hit) ?? [])];
  });
  const listed = $derived(items.length > most ? items.slice(0, most) : items);
  $effect(() => {
    void query;
    at = 0;
  });
  $effect(() => {
    list?.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  function go(c: PaletteCommand | undefined): void {
    if (!c) return;
    open = false;
    c.run();
  }
  function onkey(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown') at = Math.min(listed.length - 1, at + 1);
    else if (e.key === 'ArrowUp') at = Math.max(0, at - 1);
    else if (e.key === 'PageDown') at = Math.min(listed.length - 1, at + 8);
    else if (e.key === 'PageUp') at = Math.max(0, at - 8);
    else if (e.key === 'Enter') go(listed[at]);
    else return;
    e.preventDefault();
  }
</script>

<dialog bind:this={dialog} class="palette" aria-label={label} onclose={() => (open = false)} onclick={(e) => e.target === dialog && (open = false)}>
  <!-- svelte-ignore a11y_autofocus -->
  <input
    type="search"
    {placeholder}
    bind:value={query}
    onkeydown={onkey}
    autofocus
    role="combobox"
    aria-expanded="true"
    aria-controls="{uid}-list"
    aria-activedescendant="{uid}-{at}"
    aria-label={label}
  />
  <ul id="{uid}-list" role="listbox" bind:this={list}>
    {#each listed as c, i (c.group + c.id)}
      {@const on = i === at}
      {#if i === 0 || listed[i - 1]!.group !== c.group}<li class="group" role="presentation">{c.group}</li>{/if}
      <!-- svelte-ignore a11y_click_events_have_key_events: the field holds the focus and its keys choose -->
      <li id="{uid}-{i}" data-at={i} role="option" aria-selected={on} onpointermove={() => (at = i)} onclick={() => go(c)}>
        <span class="l">{c.label}</span>{#if c.hint}<span class="h">{c.hint}</span>{/if}
      </li>
    {:else}
      <li class="none" role="presentation">{none}</li>
    {/each}
    {#if items.length > listed.length}<li class="none" role="presentation">{more(items.length - listed.length)}</li>{/if}
  </ul>
  <p class="foot"><kbd>↑</kbd><kbd>↓</kbd> {keys.move} <kbd>↵</kbd> {keys.go} <kbd>esc</kbd> {keys.close}</p>
</dialog>

<style>
  .palette {
    margin: 12dvh auto auto;
    width: min(38rem, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    box-shadow: var(--cell-ui-shadow);
    overflow: hidden;
  }
  .palette[open] {
    display: flex;
    flex-direction: column;
    max-height: 70dvh;
  }
  .palette::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  input {
    border: 0;
    border-bottom: 1px solid var(--cell-ui-line-strong);
    border-radius: 0;
    min-height: 48px;
    padding: 0 1rem;
    font-size: 1rem;
    background: transparent;
    flex: none;
  }
  input:focus {
    outline: none;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0.3rem 0;
    overflow-y: auto;
  }
  li[role='option'] {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    padding: 0.45rem 1rem;
    cursor: pointer;
    min-width: 0;
  }
  li[aria-selected='true'] {
    background: var(--cell-ui-accent-soft);
    box-shadow: inset 2px 0 0 var(--cell-ui-accent);
  }
  .l {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .h {
    margin-left: auto;
    font: 0.72rem var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 0 1 auto;
    min-width: 0;
  }
  .group {
    font: 700 0.65rem var(--cell-ui-sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--cell-ui-faint);
    padding: 0.6rem 1rem 0.2rem;
  }
  .none {
    padding: 1rem;
    color: var(--cell-ui-soft);
  }
  .foot {
    margin: 0;
    padding: 0.4rem 1rem;
    border-top: 1px solid var(--cell-ui-line);
    font-size: 0.72rem;
    color: var(--cell-ui-faint);
    display: flex;
    gap: 0.3rem;
    align-items: center;
    flex: none;
  }
  kbd {
    font: 0.68rem var(--cell-ui-mono);
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: 2px;
    padding: 0 0.3rem;
  }
</style>
