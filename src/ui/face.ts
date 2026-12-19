// A device's face as data, by the hub's face contract, version 1 (yggi/music-commons contracts/face, pull request #97
// @ ecf80f1): its shape, what is wrong with one in the contract's words and order, its areas laid out in a box of whole
// pixels and a part's controls in theirs (decision 016). Pure: a device draws the same numbers (microcell's `face.h`).
// The shape lifted from yggi/cell-universe src/core/devices/device-face.ts @ 37b2fc8, its parts any panel-like value.

/** A button on the face: its label and, above it, its second function when the device prints one. */
export interface FaceKey {
  readonly label: string;
  readonly legend?: string | undefined;
}

/** A key that chooses what the face shows. */
export interface FaceChoiceKey {
  readonly choice: string;
}

/** What a choice button chooses: its id names the parts shown, its label is printed on it, its colour lights it. */
export interface FaceChoice {
  readonly id: string;
  readonly label: string;
  readonly tint?: string | undefined;
  /** Said on hover: its channel, what it plays. */
  readonly title?: string | undefined;
}

/** What an area holds. */
export type FaceCell =
  /** Keys in a grid of `columns`, idle or choosing; `tall` keys stand a pad high. */
  | { readonly kind: 'keys'; readonly keys: readonly (FaceKey | FaceChoiceKey)[]; readonly columns: number; readonly tall?: boolean | undefined }
  /** A part by name, `{choice}` the choice made. */
  | { readonly kind: 'part'; readonly part: string }
  /** The device's screen line. */
  | { readonly kind: 'screen' };

/** The device's colours, as it looks. */
export interface FaceLook {
  readonly face: string;
  readonly key: string;
  readonly ink: string;
  readonly line: string;
  /** What lights a chosen button with no tint of its own. */
  readonly accent?: string | undefined;
}

/** What the contract reads of a part: a panel's columns and its controls, its groups' joining it. */
export interface FacePanelNode {
  readonly group?: string | undefined;
  readonly columns?: number | undefined;
  readonly size?: number | undefined;
  readonly rows?: number | undefined;
  readonly children?: readonly FacePanelNode[] | undefined;
}
export interface FacePanel {
  readonly columns?: number | undefined;
  readonly children?: readonly FacePanelNode[] | undefined;
}

/** A device's face: a grid of named areas holding keys, parts and the screen line. `P` is what a part is (webmidi's `Panel`). */
export interface Face<P = FacePanel> {
  readonly choices: readonly FaceChoice[];
  /** The choice made until the person or the device makes another. */
  readonly chosen: string;
  /** The grid's columns, left to right: a share of what is left, or as wide as what it holds. */
  readonly columns: readonly (number | 'auto')[];
  /** Each row of the grid, its areas by name, as CSS writes `grid-template-areas`. */
  readonly areas: readonly string[];
  readonly cells: Readonly<Record<string, FaceCell>>;
  /** The panels the areas name, every choice's. */
  readonly parts: Readonly<Record<string, P>>;
  readonly look: FaceLook;
}

/** A rectangle in whole pixels. */
export interface FaceBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** An area laid out. */
export interface FaceArea extends FaceBox {
  readonly name: string;
}

/** An area row's names: split on runs of spaces. */
export const rowNames = (row: string): string[] => row.trim().split(/ +/).filter(Boolean);

/** The part an area shows for a choice. */
export const partFor = (template: string, choice: string): string => template.split('{choice}').join(choice);

export const isChoiceKey = (k: FaceKey | FaceChoiceKey): k is FaceChoiceKey => 'choice' in k;

/** Every part a face's areas name for a choice: what to silence when it is left. */
export const partsOf = (face: Face<unknown>, choice: string): string[] =>
  Object.values(face.cells).flatMap((c) => (c.kind === 'part' && c.part.includes('{choice}') ? [partFor(c.part, choice)] : []));

/** The first and last row and column that name an area, or undefined when none does. */
function spanOf(rows: readonly (readonly string[])[], name: string, columns = Infinity) {
  let r0 = -1;
  let r1 = -1;
  let c0 = Infinity;
  let c1 = -1;
  rows.forEach((row, r) =>
    row.forEach((n, k) => {
      if (n !== name || k >= columns) return;
      if (r0 < 0) r0 = r;
      r1 = r;
      c0 = Math.min(c0, k);
      c1 = Math.max(c1, k);
    }),
  );
  return r0 < 0 ? undefined : { r0, r1, c0, c1 };
}

/** What is wrong with a face, in the contract's words and order. Empty when it stands. */
export function faceProblems(face: Face<unknown>): string[] {
  const problems: string[] = [];
  const rows = face.areas.map(rowNames);
  if (rows.some((r) => r.length !== face.columns.length)) problems.push(`each row has ${face.columns.length} areas`);
  const seen = new Set<string>();
  for (const n of rows.flat()) {
    if (n === '.' || face.cells[n] || seen.has(n)) continue;
    seen.add(n);
    problems.push(`area ${n} is not described`);
  }
  const ids = face.choices.map((c) => c.id);
  if (!ids.includes(face.chosen)) problems.push(`the choice made first, ${face.chosen}, is not a choice`);
  for (const [name, cell] of Object.entries(face.cells)) {
    if (cell.kind === 'part')
      for (const id of cell.part.includes('{choice}') ? ids : ['']) if (!face.parts[partFor(cell.part, id)]) problems.push(`area ${name}: no part ${partFor(cell.part, id)}`);
    if (cell.kind === 'keys') for (const k of cell.keys) if (isChoiceKey(k) && !ids.includes(k.choice)) problems.push(`area ${name}: no choice ${k.choice}`);
  }
  for (const name of Object.keys(face.cells)) {
    const at = spanOf(rows, name);
    if (!at) continue;
    let rect = true;
    for (let r = at.r0; r <= at.r1; r++) for (let k = at.c0; k <= at.c1; k++) rect &&= rows[r]![k] === name;
    if (!rect) problems.push(`area ${name} is not a rectangle`);
  }
  return problems;
}

/**
 * The face's areas in `box`: an `auto` column as wide as the widest area alone in it (`auto[name]`, 0 when not given),
 * the rest of the width shared by the other columns' shares, each edge rounded half up so they add up exactly; rows of
 * equal height, rounded down; `gap` between. In the order the cells are written; an area no row names is left out.
 */
export function layoutFace(face: Face<unknown>, box: FaceBox, gap: number, auto: Readonly<Record<string, number>> = {}): FaceArea[] {
  const rows = face.areas.map(rowNames);
  const nc = face.columns.length;
  const nr = rows.length;
  if (nc === 0 || nr === 0) return [];
  const widths = new Array<number>(nc).fill(0);
  let fixed = gap * (nc - 1);
  let shares = 0;
  face.columns.forEach((c, k) => {
    if (c !== 'auto') return void (shares += c);
    for (const row of rows) {
      const n = row[k];
      if (n === undefined || n === '.' || !face.cells[n]) continue;
      if ((k === 0 || row[k - 1] !== n) && (k + 1 >= nc || row[k + 1] !== n)) widths[k] = Math.max(widths[k]!, auto[n] ?? 0);
    }
    fixed += widths[k]!;
  });
  const free = Math.max(0, box.w - fixed);
  let before = 0;
  face.columns.forEach((c, k) => {
    if (c === 'auto') return;
    const a = shares > 0 ? Math.floor((free * before) / shares + 0.5) : 0;
    before += c;
    const b = shares > 0 ? Math.floor((free * before) / shares + 0.5) : 0;
    widths[k] = b - a;
  });
  const xs = [box.x];
  for (let k = 0; k < nc; k++) xs.push(xs[k]! + widths[k]! + gap);
  const rowH = Math.floor((box.h - gap * (nr - 1)) / nr);
  const out: FaceArea[] = [];
  for (const name of Object.keys(face.cells)) {
    const at = spanOf(rows, name, nc);
    if (!at) continue;
    out.push({
      name,
      x: xs[at.c0]!,
      y: box.y + at.r0 * (rowH + gap),
      w: xs[at.c1]! + widths[at.c1]! - xs[at.c0]!,
      h: (at.r1 - at.r0 + 1) * rowH + (at.r1 - at.r0) * gap,
    });
  }
  return out;
}

const whole = (n: number | undefined) => Math.max(1, Math.min(255, Math.floor(n ?? 1))) || 1;

/** A part's controls in reading order, groups opened, each its size and rows (1 when absent or 0). */
export function partControls(panel: FacePanel): { size: number; rows: number }[] {
  const out: { size: number; rows: number }[] = [];
  const walk = (kids: readonly FacePanelNode[] | undefined) => {
    for (const k of kids ?? []) {
      if (k.group !== undefined) walk(k.children);
      else out.push({ size: whole(k.size), rows: whole(k.rows) });
    }
  };
  walk(panel.children);
  return out;
}

/** A part's grid's width: the panel's `columns`; where it says none, the last group's that says one; else all in one row. */
export function partColumns(panel: FacePanel): number {
  if ((panel.columns ?? 0) > 0) return panel.columns!;
  let last = 0;
  const walk = (kids: readonly FacePanelNode[] | undefined) => {
    for (const k of kids ?? [])
      if (k.group !== undefined) {
        if (typeof k.columns === 'number') last = k.columns;
        walk(k.children);
      }
  };
  walk(panel.children);
  return last > 0 ? last : partControls(panel).reduce((s, c) => s + c.size, 0);
}

/**
 * A part's controls in `box`: a grid `partColumns` wide, each control (as wide as its size, at most the grid, as tall
 * as its rows) in the first place it fits, row by row from the top, left to right; columns and rows of equal size,
 * rounded down, `gap` between. One rectangle a control, in reading order.
 */
export function layoutPanel(panel: FacePanel, box: FaceBox, gap: number): FaceBox[] {
  const cols = partColumns(panel);
  if (cols <= 0) return [];
  const used: boolean[][] = [];
  const spots = partControls(panel).map(({ size, rows: h }) => {
    const w = Math.min(size, cols);
    for (let row = 0; ; row++)
      for (let col = 0; col + w <= cols; col++) {
        let fits = true;
        for (let r = row; r < row + h && fits; r++) for (let k = col; k < col + w && fits; k++) fits = !used[r]?.[k];
        if (!fits) continue;
        while (used.length < row + h) used.push(new Array<boolean>(cols).fill(false));
        for (let r = row; r < row + h; r++) for (let k = col; k < col + w; k++) used[r]![k] = true;
        return { col, row, w, h };
      }
  });
  const nr = used.length;
  if (nr === 0) return [];
  const cw = Math.floor((box.w - gap * (cols - 1)) / cols);
  const rh = Math.floor((box.h - gap * (nr - 1)) / nr);
  return spots.map(({ col, row, w, h }) => ({ x: box.x + col * (cw + gap), y: box.y + row * (rh + gap), w: w * cw + (w - 1) * gap, h: h * rh + (h - 1) * gap }));
}
