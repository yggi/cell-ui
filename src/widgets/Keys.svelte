<!--
  Piano keys (decision 011): one keyboard for every app, to play and to read. Adapted from yggi/cell-ui's own Keys
  (#10, from yggi/cell-studio src/ui/PianoKeys.svelte and RollKeys.svelte @ c9da3f3, themselves from yggi/jambot
  apps/web/src/components/Keyboard.svelte @ 8cdb6b8), yggi/cell-universe src/ui/Keyboard.svelte @ d3fd386 (its
  decision 178) and yggi/webmidi src/ui/panels/Keys.svelte @ v0.18.0. A span (`low` to `high`) it places itself, as
  many whole octaves as fit before a white key is narrower than a finger (28 px for a mouse, 44 on touch) unless
  `fit` is off, moved by octaves on its own switcher; or `keys` the app places (webmidi's layout, a roll's rows down).
  Played on the surface's core (`ui/surface.ts`): a finger each, a finger sliding plays each key it crosses,
  struck lower louder (a black key measured on its own length), two fingers on one key until the last lifts. Two
  things are drawn apart: `shown`, notes to read, lit faintly; and what sounds, the keys held here and `sounding`
  from elsewhere, lit full, each in its pitch's colour (the hub's pitch-colour v1); a key held here ringed besides, a
  `marked` key dotted. One tab stop, the arrows along the keys, Enter or Space strikes. It says what is struck and let
  go (`onnote`) and plays nothing; without `onnote` it is only read.
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { pitchHex } from '../dsp/pitch-colour';
  import Glyph from '../ui/Glyph.svelte';
  import { Touches, type Struck, type Strike } from '../ui/surface';
  import { KEY_TOKENS } from '../web/tokens';
  import { fitSpan, KEY_MIN, keyboardLayout, keysAcross, noteName, roveTo, shiftSpan, type KeyPlace, type Span } from './keys/place';

  interface Props {
    /** The span wanted, C to C, where the app places no `keys`: shown whole where it fits, else its middle octaves. */
    low?: number | undefined;
    high?: number | undefined;
    /** Whether a span shrinks to whole octaves to keep its keys a finger wide; off, it fills its width as given. */
    fit?: boolean | undefined;
    /** Octaves the span is moved by, within MIDI's notes. */
    shift?: number | undefined;
    /** Whether the octave switcher is drawn. */
    switcher?: boolean | undefined;
    /** Keys the app places (`keysAcross`, `keysDown`), in place of a span. */
    keys?: readonly KeyPlace[] | undefined;
    /** `across`: a playing keyboard, its black keys short; `down`: a roll's keys, one a row, every key full length. */
    direction?: 'across' | 'down' | undefined;
    /** Notes to read (a score playing elsewhere, a chord to find): lit faintly. */
    shown?: ReadonlySet<number> | undefined;
    /** Notes sounding from elsewhere (MIDI in, a sequence): lit as the keys held here are. */
    sounding?: ReadonlySet<number> | undefined;
    /** The keys marked with a dot (a scale's), or none. */
    marked?: ReadonlySet<number> | null | undefined;
    /** Struck by how far along a key (`along`), or every key at this velocity. */
    velocity?: Strike | undefined;
    /** A key struck (`on`) or let go, and how hard. */
    onnote?: ((e: Struck) => void) | undefined;
    /** A key's name, what a screen reader says and a key shows: the app's, with its theory; sharps by default. */
    name?: ((note: number) => string) | undefined;
    /** A key's colour lit: the hub's pitch colour by default. */
    colourOf?: ((note: number) => string) | undefined;
    /** The ring round a key held here, as CSS takes a colour; `--cell-ui-key-held` by default. */
    tint?: string | undefined;
    /** The keys' height, as CSS takes it; the room given by default. */
    height?: string | undefined;
    /** The group's name for a screen reader. */
    label?: string | undefined;
    /** The switcher's words. */
    words?: { octave?: string; down?: string; up?: string } | undefined;
  }

  let {
    low = 48,
    high = 72,
    fit = true,
    shift = $bindable(0),
    switcher = false,
    keys,
    direction = 'across',
    shown,
    sounding,
    marked = null,
    velocity = 'along',
    onnote,
    name = noteName,
    colourOf = (n) => pitchHex(n),
    tint,
    height,
    label = 'Keys',
    words = {},
  }: Props = $props();

  const coarse = new MediaQuery('(pointer: coarse)');
  let width = $state(0);
  const wanted = $derived<Span>(shiftSpan({ low, high }, shift));
  const span = $derived(fit ? fitSpan(wanted, width, coarse.current ? KEY_MIN.coarse : KEY_MIN.fine) : wanted);
  const placed = $derived(keys ?? keysAcross(keyboardLayout(span.low, span.high)));

  // the notes held here, mirrored from the surface's core
  let held = $state<ReadonlySet<number>>(new Set());
  const touches = new Touches(
    () => onnote,
    () => velocity,
    (n) => (held = n),
  );
  // the keys changing, or the keys going, lets every note held here go
  $effect(() => {
    void placed;
    return touches.letGo;
  });

  const across = $derived(direction === 'across');
  const whites = $derived(placed.filter((k) => !k.black).length);
  // one tab stop: the key last focused, else middle C or the nearest
  let stop = $state<number | null>(null);
  const notes = $derived(placed.map((k) => k.note));
  const tabStop = $derived(stop !== null && notes.includes(stop) ? stop : notes.reduce((a, n) => (Math.abs(n - 60) < Math.abs(a - 60) ? n : a), notes[0] ?? 60));
  let board: HTMLDivElement | undefined = $state();

  function rove(e: KeyboardEvent, note: number): boolean {
    const to = roveTo(notes, note, e.key);
    if (to === null) return false;
    e.preventDefault();
    stop = to;
    board?.querySelector<HTMLElement>(`[data-note="${to}"]`)?.focus();
    return true;
  }

  const isOn = (n: number) => held.has(n) || !!sounding?.has(n);
  const shows = (k: KeyPlace) => k.label ?? (!across || ((k.note % 12) + 12) % 12 === 0 ? name(k.note) : '');
  const C = (n: number) => `C${Math.floor(n / 12) - 1}`;
  const defaults = Object.entries(KEY_TOKENS)
    .map(([t, v]) => `${t.replace('--cell-ui-', '--cell-ui-default-')}: ${v}`)
    .join('; ');
</script>

<svelte:window onblur={touches.letGo} />

<div class="cell-ui-keyboard {direction}" class:fit={fit && !keys} style={defaults} style:--tint={tint} style:--key-min="{coarse.current ? KEY_MIN.coarse : KEY_MIN.fine}px">
  <div class="scroll" bind:clientWidth={width}>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="cell-ui-keys {direction}"
      class:inert={!onnote}
      role="group"
      aria-label={label}
      bind:this={board}
      style="--whites: {whites}; --rows: {placed.length}"
      style:height
      onpointerdown={touches.pointer}
      onpointermove={touches.pointer}
      onpointerup={touches.pointer}
      onpointercancel={touches.pointer}
      onlostpointercapture={touches.pointer}
      oncontextmenu={(e) => e.preventDefault()}
    >
      {#each placed as key (key.note)}
        <button
          type="button"
          class:black={key.black}
          class:white={!key.black}
          class:first={key.first}
          class:on={isOn(key.note)}
          class:shown={!isOn(key.note) && !!shown?.has(key.note)}
          class:mine={held.has(key.note)}
          class:dot={marked?.has(key.note)}
          style={across ? `left: ${key.at}%; width: ${key.size}%` : `top: ${key.at}%; height: ${key.size}%`}
          style:--swatch={colourOf(key.note)}
          data-note={key.note}
          data-along={across ? undefined : 'x'}
          tabindex={key.note === tabStop ? 0 : -1}
          aria-label={name(key.note)}
          aria-pressed={isOn(key.note)}
          onkeydown={(e) => rove(e, key.note) || touches.key(e, key.note)}
          onkeyup={(e) => touches.key(e, key.note)}
          onfocus={() => (stop = key.note)}
          onblur={() => touches.blur(key.note)}
        >
          {#if shows(key)}<span class="name" aria-hidden="true">{shows(key)}</span>{/if}
        </button>
      {/each}
    </div>
  </div>
  {#if switcher && !keys}
    <div class="switch" role="group" aria-label={words.octave ?? 'Octave'}>
      <button type="button" aria-label={words.down ?? 'Octave down'} disabled={shiftSpan(wanted, -1) === wanted} onclick={() => (shift -= 1)}>
        <Glyph shape="minus" size="0.9em" />
      </button>
      <span class="where">
        {C(span.low)}–{C(span.high)}{#if shift}<span> · {shift > 0 ? '+' : '−'}{Math.abs(shift)} oct</span>{/if}
      </span>
      <button type="button" aria-label={words.up ?? 'Octave up'} disabled={shiftSpan(wanted, 1) === wanted} onclick={() => (shift += 1)}>
        <Glyph shape="plus" size="0.9em" />
      </button>
    </div>
  {/if}
</div>

<style>
  .cell-ui-keyboard {
    /* its keys are placed absolutely, so it takes its width from its room, never from them (a centring column) */
    width: 100%;
    --white: var(--cell-ui-key-white, var(--cell-ui-default-key-white));
    --black: var(--cell-ui-key-black, var(--cell-ui-default-key-black));
    --ink: var(--cell-ui-key-ink, var(--cell-ui-default-key-ink));
    /* a name's ink on a key not lit: an app's, else the other key's colour, so a roll's keys can sit on dark surfaces */
    --name: var(--cell-ui-key-name, var(--black));
    --name-black: var(--cell-ui-key-name-black, var(--white));
    display: flex;
    flex-direction: column;
    gap: 6px;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
  .cell-ui-keyboard.down {
    width: 52px;
    flex: none;
  }
  .scroll {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
  }
  /* fitted, no white key narrower than a finger even where a single octave is wider than the room: the keys scroll */
  .fit .scroll {
    overflow-x: auto;
  }
  .fit .cell-ui-keys.across {
    min-width: calc(var(--whites) * var(--key-min));
  }
  .cell-ui-keys {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .cell-ui-keys.across {
    border-radius: 8px;
    overflow: hidden;
  }
  .cell-ui-keys button {
    all: unset;
    box-sizing: border-box;
    position: absolute;
    display: flex;
    cursor: pointer;
    touch-action: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  .inert button {
    cursor: default;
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
    height: 62%;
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
    color: color-mix(in oklab, var(--name) 60%, transparent);
    font:
      500 9.5px/1 ui-monospace,
      monospace;
  }
  .down .black {
    background: color-mix(in oklab, var(--black) 85%, var(--white));
    color: color-mix(in oklab, var(--name-black) 60%, transparent);
  }
  .down .first {
    color: var(--name);
  }
  .down .black.first {
    color: var(--name-black);
  }
  /* a note to read: its colour, faint */
  .shown {
    background: color-mix(in oklab, var(--swatch) 35%, var(--white));
  }
  .black.shown {
    background: color-mix(in oklab, var(--swatch) 45%, var(--black));
  }
  /* a note sounding: its colour, full */
  .on,
  .down .on {
    background: var(--swatch);
    color: var(--ink);
  }
  .across .white.on {
    box-shadow: inset 0 -4px 0 color-mix(in oklab, var(--swatch) 60%, var(--black));
  }
  .mine {
    outline: 2px solid var(--tint, var(--cell-ui-key-held, var(--cell-ui-default-key-held)));
    outline-offset: -2px;
  }
  button:focus-visible {
    outline: 2px solid var(--cell-ui-focus, var(--cell-ui-default-focus));
    outline-offset: -3px;
    z-index: 3;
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
    color: var(--name);
    opacity: 0.7;
  }
  .on .name {
    color: var(--ink);
    opacity: 1;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .switch button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    min-height: 28px;
    cursor: pointer;
  }
  .where {
    font:
      0.75rem ui-monospace,
      monospace;
    opacity: 0.75;
  }
</style>
