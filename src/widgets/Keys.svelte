<!--
  Piano keys (yggi/cell-ui#10), one component for a playing keyboard and a roll's keys. Adapted from yggi/cell-studio
  src/ui/PianoKeys.svelte and src/ui/RollKeys.svelte @ c9da3f3, themselves from yggi/jambot
  apps/web/src/components/Keyboard.svelte @ 8cdb6b8. Each key is a button named by its note, placed where the app
  says (`keysAcross` from webmidi's layout, `keysDown` for a roll's rows); a finger holds a key until it lifts, a
  finger each, so chords play on a phone; velocity from how far along the key it is struck, or fixed. A key lights in
  its pitch's colour while held from anywhere (`held`), and one held here is ringed besides; a dot marks a key the app
  marks (a scale's). The keys are one tab stop, the arrows move along them, Enter or Space holds the one focused.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { pitchHex } from '../dsp/pitch-colour';
  import { KEY_TOKENS } from '../web/tokens';
  import { Fingers, velocityAt } from './keys/fingers';
  import { noteName, roveTo, type KeyPlace } from './keys/place';

  interface Props {
    keys: readonly KeyPlace[];
    /** `across`: a playing keyboard, its black keys short; `down`: a roll's keys, one a row, every key full length. */
    direction?: 'across' | 'down';
    /** The notes sounding now, from any source (MIDI in, the band, these keys): lit. */
    held?: ReadonlySet<number>;
    /** The keys marked with a dot (a scale's), or none. */
    marked?: ReadonlySet<number> | null;
    /** From how far along a key it is struck (`along`), or every key at this velocity. */
    velocity?: 'along' | number;
    /** A key pressed and let go; without them the keys only light. */
    onpress?: (note: number, velocity: number) => void;
    onrelease?: (note: number) => void;
    /** A key's name, what a screen reader says and a key shows: the app's, with its theory; sharps by default. */
    name?: (note: number) => string;
    /** A key's colour lit: the hub's pitch colour by default (C4 to B4 full). */
    colourOf?: (note: number) => string;
    /** The group's name for a screen reader. */
    label?: string;
  }

  let {
    keys,
    direction = 'across',
    held = new Set(),
    marked = null,
    velocity = 'along',
    onpress,
    onrelease,
    name = noteName,
    colourOf = (n) => pitchHex(n),
    label = 'Keys',
  }: Props = $props();

  // the notes held here (ringed), as the fingers say
  let mine = $state<ReadonlySet<number>>(new Set());
  const fingers = new Fingers({
    press: (n, v) => {
      onpress?.(n, v);
      mine = fingers.notes;
    },
    release: (n) => {
      onrelease?.(n);
      mine = fingers.notes;
    },
  });
  onDestroy(() => fingers.releaseAll());

  const across = $derived(direction === 'across');
  const whites = $derived(keys.filter((k) => !k.black).length);
  // one tab stop: the key last focused, else middle C or the nearest
  let stop = $state<number | null>(null);
  const notes = $derived(keys.map((k) => k.note));
  const tabStop = $derived(stop !== null && notes.includes(stop) ? stop : notes.reduce((a, n) => (Math.abs(n - 60) < Math.abs(a - 60) ? n : a), notes[0] ?? 60));
  let board: HTMLDivElement | undefined = $state();

  function rove(e: KeyboardEvent, note: number): boolean {
    // across, the arrows go by pitch, left lower; down, by row, the first at the top
    const to = roveTo(notes, note, e.key);
    if (to === null) return false;
    e.preventDefault();
    stop = to;
    board?.querySelector<HTMLElement>(`[data-note="${to}"]`)?.focus();
    return true;
  }

  function down(e: PointerEvent, note: number) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const v = velocity !== 'along' ? velocity : across ? velocityAt(e.clientY - r.top, r.height) : velocityAt(e.clientX - r.left, r.width);
    fingers.down(e, note, v);
  }
  const fixed = $derived(velocity === 'along' ? 100 : velocity);
  const shows = (k: KeyPlace) => k.label ?? (!across || ((k.note % 12) + 12) % 12 === 0 ? name(k.note) : '');
  const defaults = Object.entries(KEY_TOKENS)
    .map(([t, v]) => `${t.replace('--cell-ui-', '--cell-ui-default-')}: ${v}`)
    .join('; ');
</script>

<!-- (a pointer whose key went from under it, or the tab changed, lifts where the window hears it) -->
<svelte:window onblur={() => fingers.releaseAll()} onpointerup={(e) => fingers.up(e)} onpointercancel={(e) => fingers.up(e)} />

<div class="cell-ui-keys {direction}" role="group" aria-label={label} bind:this={board} style="{defaults}; --whites: {whites}; --rows: {keys.length}">
  {#each keys as key (key.note)}
    <button
      type="button"
      class:black={key.black}
      class:white={!key.black}
      class:first={key.first}
      class:on={held.has(key.note) || mine.has(key.note)}
      class:mine={mine.has(key.note)}
      class:dot={marked?.has(key.note)}
      style={across ? `left: ${key.at}%; width: ${key.size}%` : `top: ${key.at}%; height: ${key.size}%`}
      style:--swatch={colourOf(key.note)}
      data-note={key.note}
      tabindex={key.note === tabStop ? 0 : -1}
      aria-label={name(key.note)}
      aria-pressed={held.has(key.note) || mine.has(key.note)}
      onpointerdown={(e) => down(e, key.note)}
      onpointerup={(e) => fingers.up(e)}
      onpointercancel={(e) => fingers.up(e)}
      onlostpointercapture={(e) => fingers.up(e)}
      onkeydown={(e) => rove(e, key.note) || fingers.keyDown(e, key.note, fixed)}
      onfocus={() => (stop = key.note)}
      onkeyup={(e) => (e.key === 'Enter' || e.key === ' ') && fingers.keyUp(key.note)}
      onblur={() => fingers.keyUp(key.note)}
      oncontextmenu={(e) => e.preventDefault()}
    >
      {#if shows(key)}<span class="name" aria-hidden="true">{shows(key)}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .cell-ui-keys {
    --white: var(--cell-ui-key-white, var(--cell-ui-default-key-white));
    --black: var(--cell-ui-key-black, var(--cell-ui-default-key-black));
    --ink: var(--cell-ui-key-ink, var(--cell-ui-default-key-ink));
    position: relative;
    height: 100%;
    min-height: 0;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .across {
    border-radius: 8px;
    overflow: hidden;
  }
  /* a coarse pointer: no white key narrower than 44 px, no row of a roll lower than 44 px wide; the keys scroll in their box */
  @media (pointer: coarse) {
    .across {
      min-width: calc(var(--whites) * 44px);
    }
    .down {
      min-width: 44px;
    }
  }
  .down {
    width: 52px;
    flex: none;
  }
  button {
    all: unset;
    box-sizing: border-box;
    position: absolute;
    display: flex;
    cursor: pointer;
    touch-action: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  .across button {
    top: 0;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    padding-bottom: 6px;
  }
  .across .white {
    height: 100%;
    background: var(--white);
    border: 1px solid var(--black);
    border-top: 0;
    border-radius: 0 0 6px 6px;
    z-index: 1;
  }
  .across .black {
    height: 60%;
    background: var(--black);
    border: 1px solid var(--black);
    border-radius: 0 0 4px 4px;
    z-index: 2;
  }
  .down button {
    left: 0;
    right: 0;
    align-items: center;
    gap: 4px;
    padding: 0 4px 0 5px;
    background: var(--white);
    border-bottom: 1px solid color-mix(in oklab, var(--black) 25%, transparent);
    color: color-mix(in oklab, var(--black) 60%, transparent);
    font:
      500 9.5px/1 ui-monospace,
      monospace;
  }
  .down .black {
    background: color-mix(in oklab, var(--black) 85%, var(--white));
    color: color-mix(in oklab, var(--white) 60%, transparent);
  }
  .down .first {
    color: var(--black);
  }
  .down .black.first {
    color: var(--white);
  }
  .on,
  .down .on {
    background: var(--swatch);
    color: var(--ink);
  }
  .across .white.on {
    box-shadow: inset 0 -4px 0 color-mix(in oklab, var(--swatch) 60%, var(--black));
  }
  .mine {
    outline: 2px solid var(--cell-ui-key-held, var(--cell-ui-default-key-held));
    outline-offset: -2px;
  }
  button:focus-visible {
    outline: 2px solid var(--cell-ui-focus, var(--cell-ui-default-focus));
    outline-offset: -3px;
  }
  /* a marked key: a dot in its pitch's colour (dark ink once it is lit in that colour) */
  .dot::before {
    content: '';
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--swatch);
    box-shadow: 0 0 0 1.5px var(--black);
  }
  .across .dot::before {
    margin-bottom: 4px;
  }
  .down .dot::before {
    width: 6px;
    height: 6px;
  }
  .black.dot::before {
    box-shadow: 0 0 0 1.5px var(--white);
  }
  .on.dot::before {
    background: var(--ink);
  }
  .name {
    overflow: hidden;
    white-space: nowrap;
  }
  .across .name {
    font:
      600 10px/1 system-ui,
      sans-serif;
    color: var(--black);
    opacity: 0.7;
  }
  .on .name {
    color: var(--ink);
    opacity: 1;
  }
</style>
