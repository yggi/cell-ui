<!--
  A piano roll (yggi/cell-ui#11): a preset of the Plot (decision 002), notes over time and pitch, a row a semitone,
  coloured by pitch, velocity as brightness, the black keys' rows shaded; the keys beside it, one a row (`Keys`,
  down). Gathered from yggi/jambot apps/web/src/components/Roll.svelte @ cd60e46, yggi/cell-studio
  src/ui/PianoRoll.svelte @ c9da3f3 and yggi/cell-universe src/app/ScoreView.svelte: a viewer, its edits the app's.
  A tap reports the time, the row and the note under it (`onpick`); an app's handles lie in `overlay` (decision 005).
  Wheel or pinch zooms time about the pointer, a drag pans, Shift and the wheel or the up and down arrows move the
  rows; the view and the rows are bindable. Redrawn only when they or the notes change; the playhead is an element.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { indexNotes, noteAt, type NoteEvent } from '../dsp/notes';
  import { rollSpec } from '../dsp/plot';
  import type { Geometry } from '../web/render';
  import type { Struck } from '../ui/surface';
  import Keys from './Keys.svelte';
  import { chromaticRows, keysDown, noteName } from './keys/place';
  import Plot from './Plot.svelte';
  import { zoomPan } from './zoom';
  import type { RollPick } from './types';

  interface Props {
    notes: readonly NoteEvent[];
    /** The seconds shown; all the notes by default. */
    view?: [number, number] | undefined;
    /** The lowest and highest row shown, MIDI; the notes' own by default, at least an octave. */
    pitches?: [number, number] | undefined;
    /** How long the piece is, s: the notes' last end by default. */
    duration?: number | undefined;
    /** Where playback is, s. */
    playhead?: number | undefined;
    /** The keys beside the rows. */
    keys?: boolean | undefined;
    /** Rows sounding now, from elsewhere: lit full on the keys. */
    sounding?: ReadonlySet<number> | undefined;
    /** Rows to read (the notes coming): lit faintly on the keys. */
    shown?: ReadonlySet<number> | undefined;
    /** A key struck or let go (decision 011); without it the keys only light. */
    onnote?: ((e: Struck) => void) | undefined;
    /** A tap on the roll (not a drag): the app's to make an edit of. */
    onpick?: ((pick: RollPick) => void) | undefined;
    name?: ((note: number) => string) | undefined;
    /** By pitch, the look's beam, or by each note's `group` (decision 008). */
    colour?: 'pitch' | 'beam' | 'group' | undefined;
    look?: string | undefined;
    label?: string | undefined;
    overlay?: Snippet<[Geometry]> | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let {
    notes,
    view = $bindable(),
    pitches = $bindable(),
    duration,
    playhead,
    keys = true,
    sounding,
    shown: toRead,
    onnote,
    onpick,
    name = noteName,
    colour = 'pitch',
    look = 'flat',
    label = 'Piano roll',
    overlay,
    onframe,
  }: Props = $props();

  const index = $derived(indexNotes(notes));
  const length = $derived(duration ?? (index.end || 1));
  const shown = $derived<[number, number]>(view ?? [0, length]);
  const span = $derived.by<[number, number]>(() => {
    if (pitches) return pitches;
    let lo = 127;
    let hi = 0;
    for (const n of notes) ((lo = Math.min(lo, Math.floor(n.pitch))), (hi = Math.max(hi, Math.ceil(n.pitch))));
    if (lo > hi) [lo, hi] = [60, 71];
    const widen = Math.max(0, 11 - (hi - lo));
    return [Math.max(0, lo - Math.floor(widen / 2)), Math.min(127, hi + Math.ceil(widen / 2))];
  });
  const spec = $derived(rollSpec({ view: shown, pitches: span, playhead: false, colour, look }));
  const sources = $derived({ notes: index });
  const rows = $derived(keysDown(chromaticRows(span[0], span[1])));
  const at = $derived(playhead === undefined || playhead < shown[0] || playhead > shown[1] ? undefined : (playhead - shown[0]) / (shown[1] - shown[0]));

  let el: HTMLDivElement;
  const zoom = zoomPan({ el: () => el, shown: () => shown, set: (v) => (view = v), duration: () => length, narrowest: () => 0.05 });

  /** The rows moved by `by` semitones, kept inside MIDI. */
  function move(by: number) {
    const [lo, hi] = span;
    const d = Math.max(-lo, Math.min(127 - hi, Math.round(by)));
    if (d) pitches = [lo + d, hi + d];
  }
  function wheel(e: WheelEvent) {
    if (!e.shiftKey) return zoom.wheel(e);
    e.preventDefault();
    move(-Math.sign(e.deltaY || e.deltaX) * Math.max(1, Math.round(Math.abs(e.deltaY || e.deltaX) / 40)));
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      return move(e.key === 'ArrowUp' ? (e.shiftKey ? 12 : 1) : e.shiftKey ? -12 : -1);
    }
    zoom.keys(e);
  }

  // a tap, not a drag: within 4 px of where it went down
  let from: { x: number; y: number } | undefined;
  function down(e: PointerEvent) {
    from = { x: e.clientX, y: e.clientY };
    zoom.down(e);
  }
  function up(e: PointerEvent) {
    zoom.up();
    const was = from;
    from = undefined;
    if (!was || !onpick || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 4) return;
    const r = el.getBoundingClientRect();
    const time = shown[0] + ((e.clientX - r.left) / r.width) * (shown[1] - shown[0]);
    const pitch = Math.round(span[1] + 0.5 - ((e.clientY - r.top) / r.height) * (span[1] - span[0] + 1) - 0.5);
    const i = noteAt(index, time, pitch);
    onpick({ time, pitch, index: i, ...(i >= 0 ? { note: notes[i]! } : {}) });
  }
</script>

<div class="cell-ui-roll">
  {#if keys}<Keys keys={rows} direction="down" {sounding} shown={toRead} {onnote} {name} label="{label}: its keys" />{/if}
  <div
    class="roll"
    bind:this={el}
    onwheel={wheel}
    onpointerdown={down}
    onpointermove={zoom.move}
    onpointerup={up}
    onkeydown={key}
    role="slider"
    tabindex="0"
    aria-label="{label}: the view"
    aria-valuemin={0}
    aria-valuemax={length}
    aria-valuenow={shown[0]}
    aria-valuetext="{shown[0].toFixed(2)} to {shown[1].toFixed(2)} s, {name(span[0])} to {name(span[1])}"
  >
    <Plot {spec} {sources} live={false} {label} {overlay} {onframe} />
    {#if at !== undefined}<i class="playhead" style:left="{at * 100}%"></i>{/if}
  </div>
</div>

<style>
  .cell-ui-roll {
    display: flex;
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .roll {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 100%;
    touch-action: none;
    cursor: grab;
  }
  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 1.5px;
    background: var(--cell-ui-beam-core, #fff);
    pointer-events: none;
  }
  .roll:focus-visible {
    outline: 2px solid var(--cell-ui-beam, #e6e2d6);
    outline-offset: 2px;
  }
</style>
