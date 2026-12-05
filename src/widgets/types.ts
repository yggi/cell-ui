// The widgets' types an app imports without a Svelte toolchain.

/** The state of an app's take, as `LevelMeter`'s lamp shows it: waiting for the trigger, over it (previewed or recorded), or below it for less than the release. */
export type TakeState = 'waiting' | 'triggered' | 'releasing' | 'recording';
