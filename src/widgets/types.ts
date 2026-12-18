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
