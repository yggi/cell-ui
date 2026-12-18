// Lifted from yggi/cell-universe src/ui/tokens.ts @ e55a156.
// The ui layer's tokens (decision 009), named once: the controls' look (`controls.css`) and every component here read
// them, each with its dark default in `controls.css` and its light one under `.cell-ui-light`; an app maps its own.
// Beside the views' tokens (`web/tokens.ts`, decision 003), which they do not repeat. A token a later component needs
// (a rail's) comes with that component, named then. `--cell-ui-spectrum` is the twelve pitch classes' hues of the hub's
// pitch-colour v2 at the fourth octave as a gradient, C to C (decision 012), held to `dsp/pitch-colour.ts` by `tools/ui.test.ts`.
export const UI_TOKENS = [
  '--cell-ui-field',
  '--cell-ui-panel',
  '--cell-ui-raise',
  '--cell-ui-hover',
  '--cell-ui-line',
  '--cell-ui-line-strong',
  '--cell-ui-text',
  '--cell-ui-soft',
  '--cell-ui-faint',
  '--cell-ui-accent',
  '--cell-ui-accent-ink',
  '--cell-ui-accent-soft',
  '--cell-ui-ok',
  '--cell-ui-look',
  '--cell-ui-cool',
  '--cell-ui-danger',
  '--cell-ui-spectrum',
  '--cell-ui-shadow',
  '--cell-ui-radius',
  '--cell-ui-ctl',
  '--cell-ui-ctl-s',
  /** A played control's size: a knob's width, a button's, a third of an XY pad's (decision 010). */
  '--cell-ui-unit',
  /** A fader's least height (decision 010). */
  '--cell-ui-fader',
  '--cell-ui-space-1',
  '--cell-ui-space-2',
  '--cell-ui-space-3',
  '--cell-ui-space-4',
  '--cell-ui-space-5',
  '--cell-ui-space-6',
  '--cell-ui-ease',
  '--cell-ui-sans',
  '--cell-ui-mono',
  '--cell-ui-chevron',
] as const;

export type UiToken = (typeof UI_TOKENS)[number];
