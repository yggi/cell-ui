<script lang="ts">
  /**
   * A front panel (decision 021): a rack of modules, each a face, between a stage and the keys or pads; its played
   * controls numbered as slots from 1 in the order they stand, a number shown beside each where `numbered`, so a
   * controller learned to slots 1 … n turns whatever stands in them (`turn`). Which modules it holds is the app's.
   */
  import type { Snippet } from 'svelte';
  import { slotsIn, turnSlot, type Slot, type Turn } from './slots';

  interface Props {
    /** Its name, said to a screen reader. */
    label?: string | undefined;
    /** Each slot's number shown beside it. */
    numbered?: boolean | undefined;
    /** The slots as they stand, told as they change (a module put on, taken off, a control come or gone). */
    onslots?: ((slots: readonly Slot[]) => void) | undefined;
    children: Snippet;
  }

  let { label = 'Front panel', numbered = true, onslots, children }: Props = $props();

  let el = $state<HTMLElement>();

  /** Slot `n` turned, as a controller learned to it turns it: the slot, or none where there is no such slot. */
  export function turn(n: number, t: Turn): Slot | undefined {
    return el ? turnSlot(el, n, t) : undefined;
  }

  /** The slots as they stand now. */
  export function slots(): Slot[] {
    return el ? slotsIn(el) : [];
  }

  // each slot's number written on it, again as the panel's controls change
  $effect(() => {
    const root = el;
    if (!root) return;
    const show = numbered;
    let said = '';
    const renumber = () => {
      const all = slotsIn(root);
      for (const s of all) {
        if (show) s.el.setAttribute('data-slot-number', String(s.n));
        else s.el.removeAttribute('data-slot-number');
      }
      const now = all.map((s) => `${s.n}:${s.label}`).join('|');
      if (now !== said) {
        said = now;
        onslots?.(all);
      }
    };
    renumber();
    const watch = new MutationObserver(renumber);
    watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-slot', 'hidden', 'aria-label'] });
    return () => watch.disconnect();
  });
</script>

<section class="front-panel" aria-label={label} bind:this={el}>
  {@render children()}
</section>

<style>
  .front-panel {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: stretch;
  }
  .front-panel :global([data-slot-number]) {
    position: relative;
  }
  .front-panel :global([data-slot-number])::after {
    content: attr(data-slot-number);
    position: absolute;
    top: -0.35rem;
    left: -0.35rem;
    min-width: 0.9rem;
    padding: 0 0.15rem;
    border-radius: 0.45rem;
    background: var(--cell-ui-raise);
    border: 1px solid var(--cell-ui-line);
    color: var(--cell-ui-soft);
    font: 600 0.6rem/0.85rem var(--cell-ui-mono);
    text-align: center;
    pointer-events: none;
  }
</style>
