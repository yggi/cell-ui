/**
 * A step grid's edits (#57): rows × steps, each cell off, on, or on for a length of steps, and the gestures that edit it,
 * pure. A tap toggles a cell, a drag along its row sets how long it holds, and the keys move a cursor, toggle, clear and
 * lengthen; each reports an intent (`StepEdit`) the app applies to its own cells and its own undo. Gathered from
 * yggi/jambot apps/web/src/components/Rhythm.svelte @ 7ad2f5d and yggi/cell-studio src/ui/PianoRoll.svelte @ 18a6d88.
 */

/** A cell that is on: its row, its first step and how many it holds (1 by default), and its group (the app's own or the band's). */
export interface StepCell {
  readonly row: number;
  readonly step: number;
  readonly length?: number;
  readonly group?: number;
  /** Who else plays it, by number: ringed in that colour of the grid's `marks.outlines` (the band hitting it too). */
  readonly outline?: number;
}

/** An intent: a cell set on from `step` for `length` steps (made or lengthened), or the cell starting there cleared. */
export type StepEdit =
  { readonly kind: 'set'; readonly row: number; readonly step: number; readonly length: number } | { readonly kind: 'clear'; readonly row: number; readonly step: number };

/**
 * An intent applied to cells, as an app may apply it to its own: `set` replaces the cell starting there (or adds one,
 * in `group`), `clear` takes it out. A chord's columns, an undo, a source rewritten are the app's own; this is the plain case.
 */
export function applyStep(cells: readonly StepCell[], e: StepEdit, group?: number): StepCell[] {
  const at = cells.findIndex((c) => c.row === e.row && c.step === e.step);
  const rest = at < 0 ? [...cells] : cells.filter((_, i) => i !== at);
  if (e.kind === 'clear') return rest;
  const was = at < 0 ? undefined : cells[at];
  const g = was?.group ?? group;
  return [...rest, { ...was, row: e.row, step: e.step, length: e.length, ...(g !== undefined ? { group: g } : {}) }];
}

/** The cell holding a step of a row, if any: the latest starting at or before it whose length reaches it. */
export function cellAt(cells: readonly StepCell[], row: number, step: number): StepCell | undefined {
  let found: StepCell | undefined;
  for (const c of cells) if (c.row === row && c.step <= step && step < c.step + (c.length ?? 1) && (!found || c.step >= found.step)) found = c;
  return found;
}

/** What a tap on a step does: clears the cell holding it, or sets one there a step long. */
export function toggleStep(cells: readonly StepCell[], row: number, step: number): StepEdit {
  const held = cellAt(cells, row, step);
  return held ? { kind: 'clear', row, step: held.step } : { kind: 'set', row, step, length: 1 };
}

/** A pointer held on the grid: the row and step it went down on, where its cell starts, how long it has made it, whether the cell is on yet and whether it has moved. */
export interface StepDrag {
  readonly row: number;
  readonly start: number;
  readonly from: number;
  readonly length: number;
  readonly on: boolean;
  readonly moved: boolean;
  /** It went further than a tap does (a drag down a column, a scroll's start): letting go toggles nothing. */
  readonly slid?: boolean;
}

/** A pointer going down on a step of a row: on a cell, it holds that cell; on an empty step, a cell to be made there. */
export function pressStep(cells: readonly StepCell[], row: number, step: number): StepDrag {
  const held = cellAt(cells, row, step);
  return { row, start: step, from: held ? held.step : step, length: held ? (held.length ?? 1) : 1, on: !!held, moved: false };
}

/**
 * The pointer moved to a step of its row (the row it is over is not asked, so a drag down a column edits nothing).
 * Once it leaves the step it went down on, the cell runs from its start to the step under it, one step at least and
 * none past `steps`, made if it wasn't on; an edit only when that changes the cell.
 */
export function dragStep(d: StepDrag, step: number, steps: number): { drag: StepDrag; edit?: StepEdit } {
  if (!d.moved && step === d.start) return { drag: d };
  const length = Math.max(1, Math.min(steps - d.from, step - d.from + 1));
  const next: StepDrag = { ...d, length, on: true, moved: true };
  return d.on && length === d.length ? { drag: next } : { drag: next, edit: { kind: 'set', row: d.row, step: d.from, length } };
}

/** The pointer went further than a tap does without leaving its step (the widget's measure, 4 px): no tap any more. */
export const slideStep = (d: StepDrag): StepDrag => ({ ...d, slid: true });

/** The pointer let go: a tap (it never left its step nor slid) toggles that step; a drag has made its edits already. */
export function releaseStep(cells: readonly StepCell[], d: StepDrag): StepEdit | undefined {
  return d.moved || d.slid ? undefined : toggleStep(cells, d.row, d.start);
}

/** Where the keyboard's cursor is: a row by its index, top first, and a step. */
export interface StepCursor {
  readonly row: number;
  readonly step: number;
}

/**
 * A key on the focused grid: the arrows move the cursor (Home and End to the first and last step), Enter or Space
 * toggles the cell under it, Delete or Backspace clears it, and Shift with Right or Left lengthens or shortens it by a
 * step. None when the key isn't the grid's, so the page keeps it.
 */
export function stepKey(
  e: { readonly key: string; readonly shiftKey?: boolean },
  at: StepCursor,
  rows: readonly number[],
  steps: number,
  cells: readonly StepCell[],
): { cursor: StepCursor; edit?: StepEdit } | undefined {
  const row = rows[at.row];
  const clamp = (r: number, s: number): StepCursor => ({ row: Math.max(0, Math.min(rows.length - 1, r)), step: Math.max(0, Math.min(steps - 1, s)) });
  const held = row === undefined ? undefined : cellAt(cells, row, at.step);
  switch (e.key) {
    case 'ArrowUp':
      return { cursor: clamp(at.row - 1, at.step) };
    case 'ArrowDown':
      return { cursor: clamp(at.row + 1, at.step) };
    case 'ArrowLeft':
    case 'ArrowRight': {
      const by = e.key === 'ArrowRight' ? 1 : -1;
      if (!e.shiftKey || !held || row === undefined) return { cursor: clamp(at.row, at.step + by) };
      const length = Math.max(1, Math.min(steps - held.step, (held.length ?? 1) + by));
      // the cursor rides the cell's last step
      const cursor = clamp(at.row, held.step + length - 1);
      return length === (held.length ?? 1) ? { cursor } : { cursor, edit: { kind: 'set', row, step: held.step, length } };
    }
    case 'Home':
      return { cursor: clamp(at.row, 0) };
    case 'End':
      return { cursor: clamp(at.row, steps - 1) };
    case 'Enter':
    case ' ':
      return row === undefined ? undefined : { cursor: at, edit: toggleStep(cells, row, at.step) };
    case 'Delete':
    case 'Backspace':
      return row === undefined ? undefined : held ? { cursor: at, edit: { kind: 'clear', row, step: held.step } } : { cursor: at };
    default:
      return undefined;
  }
}
