// Decision 003's tokens, named once: the canvas bridge, the docs' table and the demo read this list. A look is a
// set of default values for them; an app overrides any by CSS, like any custom property.
import type { RollMarks } from '../dsp/plot';

export const TOKENS = [
  '--cell-ui-face',
  '--cell-ui-grid',
  '--cell-ui-ink',
  '--cell-ui-beam',
  '--cell-ui-beam-core',
  '--cell-ui-afterglow',
  '--cell-ui-decay',
  '--cell-ui-bloom',
  '--cell-ui-glass',
  '--cell-ui-lamp',
  '--cell-ui-hot',
  '--cell-ui-warn',
  '--cell-ui-ramp-0',
  '--cell-ui-ramp-1',
  '--cell-ui-ramp-2',
  '--cell-ui-ramp-3',
  '--cell-ui-ramp-4',
  '--cell-ui-shade',
  '--cell-ui-handle',
  '--cell-ui-marker',
] as const;

/** The tokens only an edit layer's elements read (decision 005): `Plot` gives them the look's values as defaults. */
export const EDIT_TOKENS = ['--cell-ui-shade', '--cell-ui-handle', '--cell-ui-marker'] as const satisfies readonly Token[];

export type Token = (typeof TOKENS)[number];

export interface Look {
  /** Light trace on dark (`screen`) or dark on paper (`multiply`). */
  blend: 'screen' | 'multiply';
  /** The beam's hot core and halo: three passes (decision 003), or one plain stroke. */
  glow: boolean;
  /** The glass and its lamp over the screen. */
  glass: boolean;
  /** A two-component phosphor's flash, its τ in ms (`p7`): a figure keeps a second memory, fading this fast. */
  flash?: number;
  tokens: Record<Token, string>;
}

const MAGMA = { '--cell-ui-ramp-0': '#000004', '--cell-ui-ramp-1': '#3b0f70', '--cell-ui-ramp-2': '#8c2981', '--cell-ui-ramp-3': '#de4968', '--cell-ui-ramp-4': '#fcfdbf' };

const dark = (beam: string, core: string, afterglow: string, decay: string) => ({
  '--cell-ui-face': '#0a0b0d',
  '--cell-ui-grid': 'rgba(230, 226, 214, 0.08)',
  '--cell-ui-ink': 'rgba(230, 226, 214, 0.6)',
  '--cell-ui-beam': beam,
  '--cell-ui-beam-core': core,
  '--cell-ui-afterglow': afterglow,
  '--cell-ui-decay': decay,
  '--cell-ui-bloom': '6',
  '--cell-ui-glass': 'rgba(255, 255, 255, 0.05)',
  '--cell-ui-lamp': '30% 0%',
  '--cell-ui-hot': '#ff5a4a',
  '--cell-ui-warn': '#ffb224',
  ...MAGMA,
  '--cell-ui-shade': 'rgba(10, 11, 13, 0.72)',
  '--cell-ui-handle': beam,
  '--cell-ui-marker': '#5ec8e6',
});

/**
 * The looks, by name (decision 003); `p7` keeps a figure's flash in a second memory, measured inside the budget (#8).
 */
export const LOOKS: Record<string, Look> = {
  flat: { blend: 'screen', glow: false, glass: false, tokens: dark('#e6e2d6', '#ffffff', '#8a857a', '250') },
  amber: { blend: 'screen', glow: true, glass: true, tokens: dark('#ffb224', '#fff2d6', '#a8650a', '700') },
  phosphor: { blend: 'screen', glow: true, glass: true, tokens: dark('#3dff8a', '#e8fff0', '#1f9c52', '900') },
  // A radar's P7: a blue-white flash fading in 60 ms over a yellow-green tail that holds for seconds.
  p7: { blend: 'screen', glow: true, glass: true, flash: 60, tokens: dark('#b8d4ff', '#ffffff', '#b6e85a', '1600') },
  ink: {
    blend: 'multiply',
    glow: false,
    glass: false,
    tokens: {
      ...dark('#1b2330', '#000000', '#7d8794', '400'),
      '--cell-ui-face': '#f6f3ea',
      '--cell-ui-grid': 'rgba(27, 35, 48, 0.1)',
      '--cell-ui-ink': 'rgba(27, 35, 48, 0.7)',
      '--cell-ui-hot': '#c62a1c',
      '--cell-ui-warn': '#b56b00',
      '--cell-ui-shade': 'rgba(246, 243, 234, 0.72)',
      '--cell-ui-marker': '#1f6fb2',
    },
  },
};

export function lookOf(name: string): Look {
  return LOOKS[name] ?? LOOKS.flat!;
}

/**
 * The tokens only the keys read (yggi/cell-ui#10), with their defaults: no look's, as keys are drawn by the DOM and
 * not on a Plot's face. An app maps them as it maps any other; the default is used where it doesn't.
 */
export const KEY_TOKENS = {
  '--cell-ui-key-white': '#f3f1ec',
  '--cell-ui-key-black': '#1d1d21',
  /** Text and dots on a key lit in its pitch's colour. */
  '--cell-ui-key-ink': '#111114',
  /** A name on a white key not lit: the black keys' colour where an app maps neither, full on a lap's first key, softer on the rest. */
  '--cell-ui-key-name': '#1d1d21',
  /** A name on a black key not lit: the white keys' colour where an app maps neither. */
  '--cell-ui-key-name-black': '#f3f1ec',
  /** The ring round a key held from these keys, beside one lit from elsewhere. */
  '--cell-ui-key-held': '#2bb3a3',
  '--cell-ui-focus': '#4c8dff',
} as const;

/**
 * A colour an app names as CSS takes it, resolved on an element where it is a custom property (`var(--source-1)`, a
 * fallback after the comma), so a canvas, which reads no CSS, draws the app's own colour; any other colour as it is.
 */
export function resolveColour(el: Element, colour: string): string {
  const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(colour.trim());
  if (!m) return colour;
  const value = getComputedStyle(el).getPropertyValue(m[1]!).trim();
  return value || (m[2] ? resolveColour(el, m[2]) : colour);
}

/** A roll's marks with every colour in them resolved on an element (`resolveColour`): its groups', rows', outlines' and spans'. */
export function resolveMarks(el: Element, m: RollMarks): RollMarks {
  const r = (c: string) => resolveColour(el, c);
  return {
    ...m,
    ...(m.colours ? { colours: m.colours.map(r) } : {}),
    ...(m.outlines ? { outlines: m.outlines.map(r) } : {}),
    ...(m.rowColours ? { rowColours: new Map([...m.rowColours].map(([row, c]) => [row, r(c)])) } : {}),
    ...(m.spans ? { spans: m.spans.map((sp) => ({ ...sp, colour: r(sp.colour) })) } : {}),
  };
}
