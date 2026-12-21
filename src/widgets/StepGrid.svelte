<!--
  A step grid (yggi/cell-ui#57): rows × steps, each cell off, on, or on for a length of steps, edited by hand. Drawn
  as a roll on placed rows (decision 018), time in steps, so a cell is a note and a group's shape is the roll's: the
  app's own cells and the band's apart, ghosts from elsewhere faint and never edited. A tap toggles a cell, a drag
  along its row sets how long it holds (a drag down a column edits nothing), and on the focused grid the arrows
  move a cursor, Enter or Space toggles, Delete clears, Shift and an arrow lengthens (`dsp/steps.ts`). Each edit is
  an intent (`onedit`), reported as a drag goes or once on letting go (`commit`); the cells and the undo are the app's.
  The step heard, the cursor and the lines are elements over the drawing, so a step moving redraws nothing. Wider
  than its room at `minStep` px a step, it scrolls sideways, two fingers panning it where one edits. Gathered from
  yggi/jambot apps/web/src/components/Rhythm.svelte @ 7ad2f5d and yggi/cell-studio src/ui/PianoRoll.svelte @ 18a6d88.
-->
<script lang="ts">
  import type { NoteEvent } from '../dsp/notes';
  import { indexNotes } from '../dsp/notes';
  import { rollSpec, type RollMarks } from '../dsp/plot';
  import { evenRows, rollAt, rollLayout } from '../dsp/roll';
  import { applyStep, dragStep, pressStep, releaseStep, slideStep, stepKey, cellAt, type StepCell, type StepCursor, type StepDrag, type StepEdit } from '../dsp/steps';
  import type { Struck } from '../ui/surface';
  import { resolveMarks } from '../web/tokens';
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
    /** Steps a bar: a stronger line at each bar's start. */
    bar?: number | undefined;
    /** Rows with a line under them (each lap's first row of a scale). */
    rowLines?: readonly number[] | undefined;
    /** Where what is written ends, in steps: the steps past it shaded, room to write, a dashed line at it. */
    end?: number | undefined;
    /** The share of its length a cell sounds (legato): drawn faint at its length and full for that share; 1 by default. */
    share?: number | undefined;
    /** The step heard, lit; none when stopped. */
    heard?: number | undefined;
    /** What stands beside the rows: piano keys, the rows' names, or nothing (the app's own column beside it). */
    keys?: 'piano' | 'labels' | 'none' | undefined;
    /** A row's name, on its key or label and in what a screen reader says: a note's name by default. */
    name?: ((row: number) => string) | undefined;
    /** What a screen reader hears of the cursor, in place of the grid's own words. */
    describe?: ((row: number, step: number, cell: StepCell | undefined) => string) | undefined;
    /** A key beside a row struck (decision 011): a row heard before it is set. */
    onnote?: ((e: Struck) => void) | undefined;
    /** An edit asked for: the app applies it to its cells, and keeps the undo. */
    onedit?: ((edit: StepEdit) => void) | undefined;
    /** A drag's edits as it goes (`live`), or the last one once on letting go, drawn meanwhile (`release`: each edit a rewrite). */
    commit?: 'live' | 'release' | undefined;
    /** How a cell is drawn: its group's shape, opacity and colour, its row's colour, outlines (the roll's marks; colours may be `var(--x)`). */
    marks?: RollMarks | undefined;
    /** By the cell's group (decision 008), by its row's pitch, or in the look's beam, where `marks` names no colour. */
    colour?: 'group' | 'pitch' | 'beam' | undefined;
    look?: string | undefined;
    label?: string | undefined;
    /** The width of the keys or labels beside the rows, as CSS takes it. */
    keysWidth?: string | undefined;
    /** The narrowest a step is drawn, px: a grid wider than its room scrolls sideways. */
    minStep?: number | undefined;
    /** What a touch on the grid leaves the page: nothing (`none`), or its scrolling up and down (`pan-y`, a grid in a sheet). */
    touch?: 'none' | 'pan-y' | undefined;
    onframe?: ((ms: number) => void) | undefined;
  }

  let {
    rows,
    steps,
    cells,
    ghosts = [],
    groups,
    bar,
    rowLines = [],
    end,
    share = 1,
    heard,
    keys = 'piano',
    name = noteName,
    describe,
    onnote,
    onedit,
    commit = 'live',
    marks,
    colour = 'group',
    look = 'flat',
    label = 'Step grid',
    keysWidth = '48px',
    minStep = 0,
    touch = 'none',
    onframe,
  }: Props = $props();

  // a drag reported on letting go: the cell it makes, drawn meanwhile
  let pending = $state<StepEdit | undefined>();
  const shown = $derived(pending ? applyStep(cells, pending) : cells);

  /** A cell's note: its steps as time, inset a little so neighbours stay apart. */
  const INSET = 0.06;
  const noteOf = (c: StepCell, ghost: boolean, part = 1): NoteEvent => ({
    start: c.step + INSET,
    end: c.step + Math.max(INSET * 3, (c.length ?? 1) * part) - INSET,
    pitch: c.row,
    ...(c.group !== undefined ? { group: c.group } : {}),
    ...(c.outline !== undefined ? { outline: c.outline } : {}),
    ...(ghost ? { ghost: true } : {}),
  });
  const notes = $derived(
    indexNotes([
      ...ghosts.map((c) => noteOf(c, true)),
      // under legato, a cell's length faint and its sounding share over it
      ...(share === 1 ? shown.map((c) => noteOf(c, false)) : shown.flatMap((c) => [noteOf(c, true), noteOf(c, false, share)])),
    ]),
  );
  const placed = $derived(evenRows(rows));
  const view = $derived<[number, number]>([0, steps]);
  let host = $state<HTMLDivElement>();
  const drawn = $derived(marks && host ? resolveMarks(host, marks) : marks);
  const spec = $derived(rollSpec({ view, playhead: false, colour, look, placed: { direction: 'across', ticks: 'none', ...(drawn ? { marks: drawn } : {}) } }));
  const sources = $derived({ notes, rows: placed });
  const pianoKeys = $derived(keysDown(rows.map((r) => ({ note: r, black: isBlack(r), first: r % 12 === 0 }))));
  /** The lines across: each group's start, and each bar's, stronger. */
  const lines = $derived.by(() => {
    const at = new Map<number, boolean>();
    if (groups?.length && groups.every((g) => g > 0))
      for (let s = 0, i = 0; ; i++) {
        s += groups[i % groups.length]!;
        if (s >= steps) break;
        at.set(s, false);
      }
    if (bar && bar > 0) for (let s = bar; s < steps; s += bar) at.set(s, true);
    return [...at].map(([step, strong]) => ({ step, strong }));
  });
  const under = $derived(rowLines.map((r) => rows.indexOf(r)).filter((i) => i >= 0));

  let scroller = $state<HTMLDivElement>();
  let el: HTMLDivElement;
  let cursor = $state<StepCursor>({ row: 0, step: 0 });
  let focused = $state(false);
  let held: { id: number; x: number; y: number; drag: StepDrag } | undefined;
  // two fingers pan sideways; one edits
  const touches = new Map<number, number>();
  let pan: { x: number; left: number } | undefined;
  const middle = () => [...touches.values()].reduce((a, b) => a + b, 0) / touches.size;

  /** The row and step under a point, through the roll's own layout. */
  function at(e: PointerEvent): { row: number; step: number } | undefined {
    const r = el.getBoundingClientRect();
    const hit = rollAt(rollLayout('across', view, placed), e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    if (hit.row === undefined) return undefined;
    return { row: hit.row, step: Math.max(0, Math.min(steps - 1, Math.floor(hit.time))) };
  }
  function down(e: PointerEvent) {
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, e.clientX);
      if (touches.size >= 2) {
        // a second finger: a pan, and the first finger's tap or drag is dropped
        held = undefined;
        pending = undefined;
        pan = { x: middle(), left: scroller?.scrollLeft ?? 0 };
        return;
      }
    }
    if (held || e.button > 0) return;
    const hit = at(e);
    if (!hit) return;
    if (touch === 'none') e.preventDefault();
    el.focus({ preventScroll: true });
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      // (not capturable: pointerup still ends it)
    }
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: pressStep(cells, hit.row, hit.step) };
    cursor = { row: rows.indexOf(hit.row), step: hit.step };
  }
  function move(e: PointerEvent) {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, e.clientX);
    if (pan) {
      if (scroller) scroller.scrollLeft = pan.left - (middle() - pan.x);
      return;
    }
    if (!held || e.pointerId !== held.id) return;
    const r = el.getBoundingClientRect();
    const step = Math.floor(((e.clientX - r.left) / r.width) * steps);
    // further than 4 px is no tap, as on the roll
    const slid = held.drag.slid || Math.hypot(e.clientX - held.x, e.clientY - held.y) > 4;
    const next = dragStep(slid && !held.drag.slid ? slideStep(held.drag) : held.drag, step, steps);
    held = { ...held, drag: next.drag };
    if (!next.edit) return;
    if (commit === 'release') pending = next.edit;
    else onedit?.(next.edit);
  }
  function lift(e: PointerEvent) {
    touches.delete(e.pointerId);
    if (touches.size < 2) pan = undefined;
  }
  function up(e: PointerEvent) {
    lift(e);
    if (!held || e.pointerId !== held.id) return;
    const edit = releaseStep(cells, held.drag) ?? pending;
    held = undefined;
    pending = undefined;
    if (edit) onedit?.(edit);
  }
  function cancel(e: PointerEvent) {
    lift(e);
    if (held?.id === e.pointerId) ((held = undefined), (pending = undefined));
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const r = stepKey(e, cursor, rows, steps, cells);
    if (!r) return;
    e.preventDefault();
    cursor = r.cursor;
    if (r.edit) onedit?.(r.edit);
  }
  // the cursor stays within the grid as it changes
  $effect(() => {
    if (cursor.row >= rows.length || cursor.step >= steps)
      cursor = { row: Math.max(0, Math.min(cursor.row, rows.length - 1)), step: Math.max(0, Math.min(cursor.step, steps - 1)) };
  });

  const cursorRow = $derived(rows[Math.min(cursor.row, rows.length - 1)]);
  const cursorCell = $derived(cursorRow === undefined ? undefined : cellAt(cells, cursorRow, cursor.step));
  const said = $derived(
    cursorRow === undefined
      ? label
      : describe
        ? describe(cursorRow, cursor.step, cursorCell)
        : `${label}: ${name(cursorRow)}, step ${cursor.step + 1} of ${steps}, ${cursorCell ? `on${(cursorCell.length ?? 1) > 1 ? ` for ${cursorCell.length} steps from step ${cursorCell.step + 1}` : ''}` : 'off'}`,
  );
</script>

<div class="cell-ui-step-grid" bind:this={host} style:--keys-width={keysWidth} style:--rows={rows.length} style:--steps={steps}>
  {#if keys === 'piano'}
    <div class="beside"><Keys keys={pianoKeys} direction="down" {onnote} {name} label="{label}: its keys" /></div>
  {:else if keys === 'labels'}
    <div class="beside labels" aria-hidden="true">
      {#each rows as row (row)}<span>{name(row)}</span>{/each}
    </div>
  {/if}
  <div class="scroll" bind:this={scroller}>
    <!-- one focusable application, as Studio's roll is: a grid of 64 × 48 buttons would be 3,072 tab stops and 3,072 elements -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="grid"
      bind:this={el}
      style:min-width="{steps * minStep}px"
      style:touch-action={touch}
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
      {#each under as i (i)}<i class="lap" style:top="{((i + 1) / rows.length) * 100}%" aria-hidden="true"></i>{/each}
      {#each lines as l (l.step)}<i class="group" class:strong={l.strong} style:left="{(l.step / steps) * 100}%" aria-hidden="true"></i>{/each}
      {#if end !== undefined && end < steps}
        <i class="beyond" style:left="{(Math.max(0, end) / steps) * 100}%" aria-hidden="true"></i>
        {#if end > 0}<i class="end" style:left="{(end / steps) * 100}%" aria-hidden="true"></i>{/if}
      {/if}
      {#if heard !== undefined && heard >= 0 && heard < steps}<i class="heard" style:left="{(Math.floor(heard) / steps) * 100}%" aria-hidden="true"></i>{/if}
      {#if focused}<i class="cursor" style:left="{(cursor.step / steps) * 100}%" style:top="{(cursor.row / rows.length) * 100}%" aria-hidden="true"></i>{/if}
    </div>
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
  .scroll {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
  }
  .grid {
    position: relative;
    height: 100%;
    cursor: pointer;
  }
  i {
    position: absolute;
    pointer-events: none;
  }
  /* a faint line between every step and every row; the groups' starts stronger, the bars' stronger still */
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
    opacity: 0.25;
  }
  .group.strong {
    opacity: 0.55;
  }
  .lap {
    left: 0;
    right: 0;
    height: 1px;
    background: var(--cell-ui-ink, #e6e2d6);
    opacity: 0.35;
  }
  .beyond {
    top: 0;
    bottom: 0;
    right: 0;
    background: var(--cell-ui-face, #000);
    opacity: 0.45;
  }
  .end {
    top: 0;
    bottom: 0;
    width: 0;
    border-left: 1.5px dashed var(--cell-ui-ink, #e6e2d6);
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
    outline-offset: -2px;
  }
</style>
