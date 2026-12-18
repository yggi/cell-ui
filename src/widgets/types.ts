// The widgets' types an app imports without a Svelte toolchain.

/** The state of an app's take, as `LevelMeter`'s lamp shows it: waiting for the trigger, over it (previewed or recorded), or below it for less than the release. */
export type TakeState = 'waiting' | 'triggered' | 'releasing' | 'recording';

/** A clip `LevelMeter` latches: the input's own at full scale (the take is clipped), or over full scale only after the gain (the take is whole). */
export type Clip = 'input' | 'gain' | null;

/** What a tap on a roll found (yggi/cell-ui#11): where, and the note there if any, its index into the notes (-1: none). */
export interface RollPick {
  readonly time: number;
  readonly pitch: number;
  readonly index: number;
  readonly note?: import('../dsp/notes').NoteEvent;
}

/** A pad (decision 011): the note it plays, what is printed on it, and what it was last read to hold. */
export interface Pad {
  readonly note: number;
  /** What is printed on it (`Drum 1`, `A 1`); its note's number where none. */
  readonly label?: string;
  /** Its sound's name, where known. */
  readonly name?: string;
}

/** What has sounded, as `LiveFlow` draws it: a min and a max a block, oldest first, its newest block ending `newest` seconds ago. */
export interface FlowHistory {
  readonly minmax: Float32Array;
  readonly blockSeconds: number;
  readonly newest: number;
}

/** A span over `LiveFlow`'s history, by seconds ago: a slice, how it stands, chosen or not. */
export interface FlowSpan {
  readonly key: string | number;
  readonly from: number;
  /** Seconds ago it ended; 0 while it sounds. */
  readonly to: number;
  readonly tone?: 'held' | 'soon' | 'gone' | 'kept' | 'limbo';
  /** Whether it is kept, or dropped as the history lets it go: a drop drawn thin and dashed, warning as it nears the edge. */
  readonly keep?: boolean;
  readonly label?: string;
  readonly name?: string;
  readonly chosen?: boolean;
  readonly open?: boolean;
}

/** A slice the history let go that stays in view at `LiveFlow`'s left (its keep area): kept, or in limbo while chosen. */
export interface FlowKept {
  readonly key: string | number;
  /** Its peaks, a min and a max a block. */
  readonly minmax: Float32Array;
  readonly tone: 'kept' | 'limbo';
  readonly label?: string;
  readonly name?: string;
  readonly chosen?: boolean;
}

/** `LiveFlow`'s words, each with an English default. */
export interface FlowWords {
  /** Over the keep area. */
  readonly kept?: string;
  /** Over the history while it is held. */
  readonly held?: string;
  /** At the history's right edge. */
  readonly now?: string;
  /** The clip button, for the input's clip and the gain's. */
  readonly clip?: string;
  readonly over?: string;
  /** The trigger's handle. */
  readonly trigger?: string;
  /** A slice on the picture or in the keep area, for a reader. */
  readonly slice?: (s: { readonly label?: string; readonly name?: string; readonly tone?: string }) => string;
  /** The clip button for a reader, and its title. */
  readonly clipSaid?: (clip: Clip) => string;
  readonly clipWhy?: (clip: Clip) => string;
  /** The readout's title. */
  readonly loudest?: string;
}

/** A lane of `LevelLanes`: a channel's levels over time (a ring of peaks, 0 to 1, `end` the next to be written) and its level now. */
export interface Lane {
  readonly label: string;
  readonly ring: Float32Array;
  readonly end: number;
  /** Its peak now, 0 to 1, falling as a meter's does. */
  readonly level: number;
  /** Its live samples, for a scope between its history and its meter, as `LiveFlow` has. */
  readonly scope?: { readonly source: import('../web/tap').Tap; readonly channel: number } | undefined;
}
