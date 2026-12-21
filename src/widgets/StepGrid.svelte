<!--
  A step grid (yggi/cell-ui#57): rows × steps, each cell off, on, or on for a length of steps, edited by hand. Drawn
  as a roll on placed rows (decision 018), time in steps, so a cell is a note and a group's shape is the roll's: the
  app's own cells and the band's apart, ghosts from elsewhere faint and never edited. A tap toggles a cell, a drag
  along its row sets how long it holds (a drag down a column scrolls nothing), and on the focused grid the arrows
  move a cursor, Enter or Space toggles, Delete clears, Shift and an arrow lengthens (`dsp/steps.ts`). Each edit is
  an intent (`onedit`); the cells and the undo are the app's. The step heard is lit, an element over the drawing, so
  a step moving redraws nothing. Gathered from yggi/jambot apps/web/src/components/Rhythm.svelte @ 7ad2f5d and
  yggi/cell-studio src/ui/PianoRoll.svelte @ 18a6d88.
-->
<script lang="ts">
  import type { NoteEvent } from '../dsp/notes';
  import { indexNotes } from '../dsp/notes';
  import { rollSpec, type RollMarks } from '../dsp/plot';
  import { evenRows, rollAt, rollLayout } from '../dsp/roll';
  import { dragStep, pressStep, releaseStep, slideStep, stepKey, cellAt, type StepCell, type StepCursor, type StepDrag, type StepEdit } from '../dsp/steps';
  import type { Struck } from '../ui/surface';
  import Keys from './Keys.svelte';
  import { isBlack, keysDown, noteName } from './keys/place';
  import Plot from './Plot.svelte';

  interface Props {
    /** The rows, top first: MIDI notes beside piano keys, or any numbers (a kit's sounds) beside their labels. */
    rows: readonly number[];
    /** How many steps across. */
    steps: number;
    /** The cells that are on. */
    cells: readonly StepCell[];
    /** Cells from elsewhere, drawn faint, never edited. */
    ghosts?: readonly StepCell[] | undefined;
    /** How the steps group (a meter's beats, as steps each, repeated across): a line at each group's start. */
    groups?: readonly number[] | undefined;
    /** The step heard, lit; none when stopped. */
    heard?: number | undefined;
    /** What stands beside the rows: piano keys, the rows' names, or nothing. */
    keys?: 'piano' | 'labels' | 'none' | undefined;
    /** A row's name, on its key or label and in what a screen reader says: a note's name by default. */
    name?: ((row: number) => string) | undefined;
    /** A key beside a row struck (decision 011): a row heard before it is set. */
    onnote?: ((e: Struck) => void) | undefined;
    /** An edit asked for: the app applies it to its cells, and keeps the undo. */
    onedit?: ((edit: StepEdit) => void) | undefined;
    /** How a cell is drawn: its group's shape and opacity (the roll's marks). */
    marks?: RollMarks | undefined;
    /** By the cell's group (decision 008), by its row's pitch, or in the look's beam. */
    colour?: 'group' | 'pitch' | 'beam' | undefined;
    look?: string | undefined;
    label?: string | undefined;
    /** The width of the keys or labels beside the rows, as CSS takes it. */
    keysWidth?: string | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let {
    rows,
    steps,
    cells,
    ghosts = [],
    groups,
    heard,
    keys = 'piano',
    name = noteName,
    onnote,
    onedit,
    marks,
    colour = 'group',
    look = 'flat',
    label = 'Step grid',
    keysWidth = '48px',
    onframe,
  }: Props = $props();

  /** A cell's note: its steps as time, inset a little so neighbours stay apart. */
  const INSET = 0.06;
  const noteOf = (c: StepCell, ghost: boolean): NoteEvent => ({
    start: c.step + INSET,
    end: c.step + (c.length ?? 1) - INSET,
    pitch: c.row,
    ...(c.group !== undefined ? { group: c.group } : {}),
    ...(ghost ? { ghost: true } : {}),
  });
  const notes = $derived(indexNotes([...ghosts.map((c) => noteOf(c, true)), ...cells.map((c) => noteOf(c, false))]));
  const placed = $derived(evenRows(rows));
  const view = $derived<[number, number]>([0, steps]);
  const spec = $derived(rollSpec({ view, playhead: false, colour, look, placed: { direction: 'across', ticks: 'none', ...(marks ? { marks } : {}) } }));
  const sources = $derived({ notes, rows: placed });
  const pianoKeys = $derived(keysDown(rows.map((r) => ({ note: r, black: isBlack(r), first: r % 12 === 0 }))));
  /** The groups' starts, in steps after the first. */
  const lines = $derived.by(() => {
    const at: number[] = [];
    if (!groups?.length || groups.some((g) => !(g > 0))) return at;
    for (let s = 0, i = 0; ; i++) {
      s += groups[i % groups.length]!;
      if (s >= steps) return at;
      at.push(s);
    }
  });

  let el: HTMLDivElement;
  let cursor = $state<StepCursor>({ row: 0, step: 0 });
  let focused = $state(false);
  let held: { id: number; x: number; y: number; drag: StepDrag } | undefined;

  /** The row and step under a point, through the roll's own layout. */
  function under(e: PointerEvent): { row: number; step: number } | undefined {
    const r = el.getBoundingClientRect();
    const hit = rollAt(rollLayout('across', view, placed), e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    if (hit.row === undefined) return undefined;
    return { row: hit.row, step: Math.max(0, Math.min(steps - 1, Math.floor(hit.time))) };
  }
  function down(e: PointerEvent) {
    if (held || e.button > 0) return;
    const at = under(e);
    if (!at) return;
    e.preventDefault();
    el.focus({ preventScroll: true });
    el.setPointerCapture?.(e.pointerId);
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: pressStep(cells, at.row, at.step) };
    cursor = { row: rows.indexOf(at.row), step: at.step };
  }
  function move(e: PointerEvent) {
    if (!held || e.pointerId !== held.id) return;
    const r = el.getBoundingClientRect();
    const step = Math.floor(((e.clientX - r.left) / r.width) * steps);
    // further than 4 px is no tap, as on the roll
    const slid = held.drag.slid || Math.hypot(e.clientX - held.x, e.clientY - held.y) > 4;
    const next = dragStep(slid && !held.drag.slid ? slideStep(held.drag) : held.drag, step, steps);
    held = { ...held, drag: next.drag };
    if (next.edit) onedit?.(next.edit);
  }
  function up(e: PointerEvent) {
    if (!held || e.pointerId !== held.id) return;
    const edit = releaseStep(cells, held.drag);
    held = undefined;
    if (edit) onedit?.(edit);
  }
  function cancel(e: PointerEvent) {
    if (held?.id === e.pointerId) held = undefined;
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const r = stepKey(e, cursor, rows, steps, cells);
    if (!r) return;
    e.preventDefault();
    cursor = r.cursor;
    if (r.edit) onedit?.(r.edit);
  }

  const cursorRow = $derived(rows[Math.min(cursor.row, rows.length - 1)]);
  const cursorCell = $derived(cursorRow === undefined ? undefined : cellAt(cells, cursorRow, cursor.step));
  const said = $derived(
    cursorRow === undefined
      ? label
      : `${label}: ${name(cursorRow)}, step ${cursor.step + 1} of ${steps}, ${cursorCell ? `on${(cursorCell.length ?? 1) > 1 ? ` for ${cursorCell.length} steps from step ${cursorCell.step + 1}` : ''}` : 'off'}`,
  );
</script>

<div class="cell-ui-step-grid" style:--keys-width={keysWidth} style:--rows={rows.length} style:--steps={steps}>
  {#if keys === 'piano'}
    <div class="beside"><Keys keys={pianoKeys} direction="down" {onnote} {name} label="{label}: its keys" /></div>
  {:else if keys === 'labels'}
    <div class="beside labels" aria-hidden="true">
      {#each rows as row (row)}<span>{name(row)}</span>{/each}
    </div>
  {/if}
  <!-- one focusable application, as Studio's roll is: a grid of 64 × 48 buttons would be 3,072 tab stops and 3,072 elements -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="grid"
    bind:this={el}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={cancel}
    onkeydown={key}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
    role="application"
    tabindex="0"
    aria-label={said}
    data-cursor="{cursor.row} {cursor.step}"
  >
    <Plot {spec} {sources} live={false} {label} {onframe} />
    <i class="cells" aria-hidden="true"></i>
    {#each lines as at (at)}<i class="group" style:left="{(at / steps) * 100}%" aria-hidden="true"></i>{/each}
    {#if heard !== undefined && heard >= 0 && heard < steps}<i class="heard" style:left="{(Math.floor(heard) / steps) * 100}%" aria-hidden="true"></i>{/if}
    {#if focused}<i class="cursor" style:left="{(cursor.step / steps) * 100}%" style:top="{(cursor.row / rows.length) * 100}%" aria-hidden="true"></i>{/if}
  </div>
</div>

<style>
  .cell-ui-step-grid {
    display: flex;
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .beside {
    flex: none;
    width: var(--keys-width);
    display: flex;
  }
  .labels {
    flex-direction: column;
  }
  .labels span {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    padding: 0 6px;
    overflow: hidden;
    font: 0.66rem var(--cell-ui-mono);
    color: var(--cell-ui-ink, #e6e2d6);
    white-space: nowrap;
  }
  .grid {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 100%;
    touch-action: none;
    cursor: pointer;
  }
  i {
    position: absolute;
    pointer-events: none;
  }
  /* a faint line between every step and every row; the groups' starts stronger */
  .cells {
    inset: 0;
    background:
      linear-gradient(to right, var(--cell-ui-grid, #2a2a30) 1px, transparent 1px) 0 0 / calc(100% / var(--steps)) 100%,
      linear-gradient(to bottom, var(--cell-ui-grid, #2a2a30) 1px, transparent 1px) 0 0 / 100% calc(100% / var(--rows));
    opacity: 0.6;
  }
  .group {
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--cell-ui-ink, #e6e2d6);
    opacity: 0.35;
  }
  .heard {
    top: 0;
    bottom: 0;
    width: calc(100% / var(--steps));
    background: var(--cell-ui-beam, #e6e2d6);
    opacity: 0.14;
  }
  .cursor {
    width: calc(100% / var(--steps));
    height: calc(100% / var(--rows));
    box-sizing: border-box;
    outline: 2px solid var(--cell-ui-beam, #e6e2d6);
    outline-offset: -2px;
  }
  .grid:focus-visible {
    outline: 2px solid var(--cell-ui-beam, #e6e2d6);
    outline-offset: 2px;
  }
</style>
