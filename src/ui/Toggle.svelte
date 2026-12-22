<script lang="ts">
  /**
   * Lifted from yggi/webmidi src/ui/panels/Toggle.svelte @ a5fb8d5 (decision 010).
   * A button, on while it is held, or a switch, which a press flips: a key with a light that is on with it. A button's
   * pointer is kept, so a finger that slides off it still releases it. `onmove` says 1 for on, 0 for off, as the other
   * controls say their values. A switch looks like a key with a light, or (`look: 'slide'`, decision 023) a switch whose
   * thumb slides across to on, a latch's.
   */
  import { follow } from './pointer';

  interface Props {
    on: boolean;
    label: string;
    /** `button`: on while held; `switch`: flipped by a press. */
    kind: 'button' | 'switch';
    /** How a switch looks: a key with a light, or a thumb sliding to on. */
    look?: 'key' | 'slide' | undefined;
    /** Its own colour, in place of the accent. */
    tint?: string | undefined;
    onpress?: (() => void) | undefined;
    onmove: (x: number) => void;
    onlift?: (() => void) | undefined;
  }

  let { on, label, kind, look = 'key', tint, onpress, onmove, onlift }: Props = $props();

  function down(e: PointerEvent) {
    if (kind !== 'button') return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).focus();
    hold();
    follow(e, { end: release });
  }
  const hold = () => (onpress?.(), onmove(1));
  const release = () => (onmove(0), onlift?.());
  const isKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
</script>

{#if kind === 'switch' && look === 'slide'}
  <button type="button" class="slide" role="switch" aria-checked={on} aria-label={label} style:--tint={tint} onclick={() => onmove(on ? 0 : 1)}>
    <span class="thumb" aria-hidden="true"></span>
  </button>
{:else if kind === 'switch'}
  <button type="button" class="toggle" role="switch" aria-checked={on} aria-label={label} style:--tint={tint} onclick={() => onmove(on ? 0 : 1)}>
    <span class="light" aria-hidden="true"></span>
  </button>
{:else}
  <button
    type="button"
    class="toggle"
    aria-pressed={on}
    aria-label={label}
    style:--tint={tint}
    onpointerdown={down}
    onkeydown={(e) => isKey(e) && !e.repeat && (e.preventDefault(), hold())}
    onkeyup={(e) => isKey(e) && (e.preventDefault(), release())}
  >
    <span class="light" aria-hidden="true"></span>
  </button>
{/if}

<style>
  .toggle {
    display: grid;
    place-items: center;
    width: var(--cell-ui-unit);
    height: calc(var(--cell-ui-unit) * 0.8);
    padding: 0;
    border: 1px solid var(--cell-ui-line);
    border-radius: calc(var(--cell-ui-radius) * 2);
    background: var(--cell-ui-raise);
    box-shadow:
      0 2px 0 color-mix(in oklab, var(--cell-ui-text) 14%, transparent),
      0 1px 0 rgb(255 255 255 / 0.2) inset;
    cursor: pointer;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    transition:
      transform 0.06s,
      box-shadow 0.06s;
  }
  .light {
    width: 16px;
    height: 5px;
    border-radius: 3px;
    background: var(--cell-ui-faint);
    transition: background 0.08s;
  }
  /* on: pressed in, its light lit */
  .toggle:is([aria-pressed='true'], [aria-checked='true']) {
    border-color: color-mix(in oklab, var(--tint, var(--cell-ui-accent)) 60%, var(--cell-ui-line));
    background: color-mix(in oklab, var(--tint, var(--cell-ui-accent)) 12%, var(--cell-ui-raise));
    box-shadow: 0 0 0 color-mix(in oklab, var(--cell-ui-text) 14%, transparent);
    transform: translateY(2px);
  }
  .toggle:is([aria-pressed='true'], [aria-checked='true']) .light {
    background: var(--tint, var(--cell-ui-accent));
    box-shadow: 0 0 8px color-mix(in oklab, var(--tint, var(--cell-ui-accent)) 70%, transparent);
  }
  /* a switch that slides: a track, its thumb at the left for off and the right for on, the track lit */
  .slide {
    position: relative;
    width: calc(var(--cell-ui-unit) * 0.95);
    height: calc(var(--cell-ui-unit) * 0.5);
    padding: 0;
    border: 1px solid var(--cell-ui-line);
    border-radius: 999px;
    background: var(--cell-ui-field);
    cursor: pointer;
    touch-action: manipulation;
    transition:
      background 0.1s,
      border-color 0.1s;
  }
  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: calc(var(--cell-ui-unit) * 0.5 - 6px);
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--cell-ui-faint);
    box-shadow: 0 1px 1.5px rgb(0 0 0 / 0.25);
    transition:
      transform 0.12s,
      background 0.1s;
  }
  .slide[aria-checked='true'] {
    border-color: color-mix(in oklab, var(--tint, var(--cell-ui-accent)) 60%, var(--cell-ui-line));
    background: color-mix(in oklab, var(--tint, var(--cell-ui-accent)) 30%, var(--cell-ui-raise));
  }
  .slide[aria-checked='true'] .thumb {
    transform: translateX(calc(var(--cell-ui-unit) * 0.45));
    background: var(--tint, var(--cell-ui-accent));
  }
  .slide:focus-visible,
  .toggle:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    .toggle,
    .light,
    .slide,
    .thumb {
      transition: none;
    }
  }
</style>
