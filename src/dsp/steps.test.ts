import { describe, expect, it } from 'vitest';
import { applyStep, cellAt, dragStep, pressStep, releaseStep, slideStep, stepKey, toggleStep, type StepCell, type StepDrag, type StepEdit } from './steps';

/** The app's side: applying an intent to its cells, as an app would. */
function apply(cells: readonly StepCell[], e: StepEdit): StepCell[] {
  const rest = cells.filter((c) => !(c.row === e.row && c.step === e.step));
  return e.kind === 'set' ? [...rest, { row: e.row, step: e.step, length: e.length }] : rest;
}

/** A pointer down at a step, through the steps given, and up: the edits it made, in order. */
function gesture(cells: readonly StepCell[], row: number, through: readonly number[], steps = 16): StepEdit[] {
  const edits: StepEdit[] = [];
  let d: StepDrag = pressStep(cells, row, through[0]!);
  for (const step of through.slice(1)) {
    const r = dragStep(d, step, steps);
    d = r.drag;
    if (r.edit) edits.push(r.edit);
  }
  const last = releaseStep(cells, d);
  if (last) edits.push(last);
  return edits;
}

describe('a step grid’s edits (#57)', () => {
  const cells: StepCell[] = [
    { row: 36, step: 0 },
    { row: 60, step: 4, length: 3 },
  ];

  it('finds the cell holding a step, through its length', () => {
    expect(cellAt(cells, 60, 6)).toEqual(cells[1]);
    expect(cellAt(cells, 60, 7)).toBeUndefined();
    expect(cellAt(cells, 36, 1)).toBeUndefined();
  });

  it('toggles on a tap: an empty step set a step long, a held step’s cell cleared from its start', () => {
    expect(gesture(cells, 38, [2])).toEqual([{ kind: 'set', row: 38, step: 2, length: 1 }]);
    expect(gesture(cells, 60, [5])).toEqual([{ kind: 'clear', row: 60, step: 4 }]);
    expect(toggleStep(cells, 36, 0)).toEqual({ kind: 'clear', row: 36, step: 0 });
  });

  it('sets the length by a drag along the row, an edit at each change, from an empty step or a held cell', () => {
    expect(gesture(cells, 40, [2, 3, 3, 5])).toEqual([
      { kind: 'set', row: 40, step: 2, length: 2 },
      { kind: 'set', row: 40, step: 2, length: 4 },
    ]);
    // a cell held from its middle shortens to the step under the pointer, never below one step
    expect(gesture(cells, 60, [5, 4, 1])).toEqual([{ kind: 'set', row: 60, step: 4, length: 1 }]);
    // dragged back to where it went down, it is still a drag, not a tap: nothing toggles
    expect(gesture(cells, 60, [6, 7, 6])).toEqual([
      { kind: 'set', row: 60, step: 4, length: 4 },
      { kind: 'set', row: 60, step: 4, length: 3 },
    ]);
    // an empty step dragged left is made a step long, and never past the grid's end
    expect(gesture(cells, 41, [3, 1])).toEqual([{ kind: 'set', row: 41, step: 3, length: 1 }]);
    expect(gesture(cells, 41, [14, 40], 16)).toEqual([{ kind: 'set', row: 41, step: 14, length: 2 }]);
  });

  it('toggles nothing when the pointer slid down a column without leaving its step', () => {
    const d = dragStep(slideStep(pressStep(cells, 60, 5)), 5, 16);
    expect(d.edit).toBeUndefined();
    expect(releaseStep(cells, d.drag)).toBeUndefined();
  });

  it('applies an intent as an app would: a set replaces the cell there keeping its group, a clear takes it out', () => {
    const own = [{ row: 60, step: 4, length: 3, group: 2 }];
    expect(applyStep(own, { kind: 'set', row: 60, step: 4, length: 5 })).toEqual([{ row: 60, step: 4, length: 5, group: 2 }]);
    expect(applyStep(own, { kind: 'set', row: 62, step: 0, length: 1 }, 0)).toEqual([...own, { row: 62, step: 0, length: 1, group: 0 }]);
    expect(applyStep(own, { kind: 'clear', row: 60, step: 4 })).toEqual([]);
    expect(applyStep(own, { kind: 'clear', row: 60, step: 5 })).toEqual(own);
  });

  it('applies: a tap then a drag leaves the cell the app keeps', () => {
    let kept: StepCell[] = [...cells];
    for (const e of [...gesture(kept, 50, [8])]) kept = apply(kept, e);
    for (const e of gesture(kept, 50, [8, 9, 10])) kept = apply(kept, e);
    expect(cellAt(kept, 50, 10)).toEqual({ row: 50, step: 8, length: 3 });
  });

  describe('the keys', () => {
    const rows = [60, 50, 36];
    const key = (k: string, at: { row: number; step: number }, shiftKey = false) => stepKey({ key: k, shiftKey }, at, rows, 8, cells);

    it('move the cursor within the grid', () => {
      expect(key('ArrowDown', { row: 0, step: 3 })).toEqual({ cursor: { row: 1, step: 3 } });
      expect(key('ArrowDown', { row: 2, step: 3 })).toEqual({ cursor: { row: 2, step: 3 } });
      expect(key('ArrowUp', { row: 0, step: 3 })).toEqual({ cursor: { row: 0, step: 3 } });
      expect(key('ArrowRight', { row: 0, step: 7 })).toEqual({ cursor: { row: 0, step: 7 } });
      expect(key('ArrowLeft', { row: 0, step: 0 })).toEqual({ cursor: { row: 0, step: 0 } });
      expect(key('End', { row: 1, step: 2 })).toEqual({ cursor: { row: 1, step: 7 } });
      expect(key('Home', { row: 1, step: 2 })).toEqual({ cursor: { row: 1, step: 0 } });
    });

    it('toggle with Enter or Space, clear with Delete or Backspace', () => {
      expect(key('Enter', { row: 1, step: 2 })?.edit).toEqual({ kind: 'set', row: 50, step: 2, length: 1 });
      expect(key(' ', { row: 0, step: 6 })?.edit).toEqual({ kind: 'clear', row: 60, step: 4 });
      expect(key('Delete', { row: 0, step: 5 })?.edit).toEqual({ kind: 'clear', row: 60, step: 4 });
      expect(key('Backspace', { row: 1, step: 5 })).toEqual({ cursor: { row: 1, step: 5 } });
    });

    it('lengthen and shorten with Shift and an arrow, the cursor riding the cell’s last step, within the grid', () => {
      expect(key('ArrowRight', { row: 0, step: 4 }, true)).toEqual({ cursor: { row: 0, step: 7 }, edit: { kind: 'set', row: 60, step: 4, length: 4 } });
      expect(key('ArrowLeft', { row: 0, step: 6 }, true)).toEqual({ cursor: { row: 0, step: 5 }, edit: { kind: 'set', row: 60, step: 4, length: 2 } });
      expect(stepKey({ key: 'ArrowRight', shiftKey: true }, { row: 0, step: 4 }, rows, 7, cells)).toEqual({ cursor: { row: 0, step: 6 } });
      expect(key('ArrowLeft', { row: 2, step: 0 }, true)).toEqual({ cursor: { row: 2, step: 0 } });
      // with no cell under it, Shift and an arrow only moves
      expect(key('ArrowRight', { row: 1, step: 0 }, true)).toEqual({ cursor: { row: 1, step: 1 } });
    });

    it('leave any other key to the page', () => {
      expect(key('a', { row: 0, step: 0 })).toBeUndefined();
      expect(key('Tab', { row: 0, step: 0 })).toBeUndefined();
    });
  });
});
