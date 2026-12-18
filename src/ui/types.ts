// The ui layer's shapes its components take (decision 012): kept apart from the components so an app imports them as
// types from the layer's index.

export interface ChoiceOption<V extends string = string> {
  readonly value: V;
  readonly label: string;
  /** Shorter, for the button on a phone. */
  readonly short?: string;
  /** A word under its label in the menu. */
  readonly hint?: string;
}

/** One thing that changes: its name, what it was and what it becomes, each in words ('—' where there is none). */
export interface DeltaRow {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string;
}

export interface Fact {
  readonly text: string;
  /** Where it leads, where it is a count of a place. */
  readonly href?: string | undefined;
  readonly title?: string | undefined;
}

export interface SegmentedOption<V> {
  readonly value: V;
  readonly label: string;
  readonly title?: string;
  readonly disabled?: boolean;
}

export interface Step {
  readonly id: string;
  /** Its name, and its button's. */
  readonly label: string;
  /** What it does, or what it did. */
  readonly says: string;
  /** Done, the one to do next, or not yet possible. */
  readonly state: 'done' | 'next' | 'later';
  /** Why it can't be done yet, as its button's title. */
  readonly why?: string | undefined;
  /** Its button's words, where they are not its name (Verify all). */
  readonly act?: string | undefined;
}

export interface Tab {
  readonly id: string;
  readonly label: string;
  /** A count beside the word, or a fraction like `3/16`; nothing at 0 or none. */
  readonly count?: number | string | undefined;
  readonly hot?: boolean;
}

export interface TableColumn {
  readonly id: string;
  readonly label: string;
  /** Where its cells stand: numbers and actions at the end. */
  readonly align?: 'start' | 'center' | 'end';
  /** Its width, as CSS takes it (`6rem`, `1%` to hug its content); the rest share what is left. */
  readonly width?: string;
  /** Its heading for a reader alone: a column of marks or of actions. */
  readonly quiet?: boolean;
}

/** A row of a tree: its id (unique in the tree), the words type-ahead matches, its children when it is a branch. */
export interface TreeNode<T = unknown> {
  readonly id: string;
  readonly label: string;
  readonly data: T;
  readonly children?: readonly TreeNode<T>[];
}

/** A thing the palette can do: go somewhere or run something. */
export interface PaletteCommand {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  readonly hint?: string;
  readonly words?: string;
  readonly run: () => void;
}

/** One thing to choose: its own name, what it belongs to (a heading), a line on it, and words to filter it by. */
export interface ChooserItem {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  /** A line under its name: what it is. */
  readonly detail?: string;
  /** Words it is filtered by, as chips (`bass`, `drums`); its group is one already. */
  readonly tags?: readonly string[];
}

/** What a custom dialog's snippet gives back as it changes: its answer so far, whether it may be given, a note beside the buttons. */
export type Take = (value: unknown, ready: boolean, note?: string) => void;

/** A pane's width in px, kept by the app: its bounds, and what setting and resetting it does. */
export interface PaneSize {
  readonly current: number;
  readonly min: number;
  readonly max: number;
  set(px: number): void;
  reset(): void;
}
