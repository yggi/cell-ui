// A pitch's colour, by the hub's pitch-colour contract, version 1 (yggi/music-commons contracts/pitch-colour,
// pull request #85 @ d4c6b3e): hue by pitch class with the natural notes as anchors, saturation and lightness by
// octave, C4 to B4 full. A pitch is a MIDI number (C4 = 60, fractional allowed); a frequency goes through `midiOf`.

/** The natural notes' hues in HSL degrees: C red, D orange, E yellow, F green, G light blue, A violet, B pink. */
export const PITCH_HUES = { C: 0, D: 30, E: 55, F: 120, G: 195, A: 270, B: 320 } as const;

/** Each natural's pitch class and hue, with C again at 12 and 360 so B runs on to it. */
const ANCHORS: readonly (readonly [number, number])[] = [
  [0, PITCH_HUES.C],
  [2, PITCH_HUES.D],
  [4, PITCH_HUES.E],
  [5, PITCH_HUES.F],
  [7, PITCH_HUES.G],
  [9, PITCH_HUES.A],
  [11, PITCH_HUES.B],
  [12, 360],
];

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A pitch class's hue in degrees (fractional allowed): linear in semitones between the natural notes. */
export function pitchHue(pitchClass: number): number {
  const p = mod(pitchClass, 12);
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [a, from] = ANCHORS[i]!;
    const [b, to] = ANCHORS[i + 1]!;
    if (p < b) return mod(from + ((to - from) * (p - a)) / (b - a), 360);
  }
  return 0;
}

/** Saturation and lightness in percent for `octave` octaves from the fourth: full there, lighter above, darker below. */
export function pitchTone(octave: number): { s: number; l: number } {
  return { s: Math.max(40, 100 - 15 * Math.abs(octave)), l: Math.min(88, Math.max(12, 50 + 10 * octave)) };
}

export interface PitchColour {
  /** Degrees. */
  readonly hue: number;
  /** Percent. */
  readonly s: number;
  /** Percent. */
  readonly l: number;
}

/**
 * A pitch's colour. Stepped (the default) for notes: the octave is whole, C4 to B4 is 0. Smooth for a continuous
 * axis such as a spectrum's: the octave runs on with the pitch, so no seam is drawn at each C.
 */
export function pitchColour(midi: number, form: 'stepped' | 'smooth' = 'stepped'): PitchColour {
  const octave = form === 'smooth' ? (midi - 60) / 12 : Math.floor(midi / 12) - 5;
  return { hue: pitchHue(midi), ...pitchTone(octave) };
}

/** HSL (degrees, percent, percent) to sRGB channels 0 to 255. */
export function hslRgb(hue: number, s: number, l: number): [number, number, number] {
  const S = s / 100;
  const L = l / 100;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/**
 * `#rrggbb` for a group's colour (decision 008): the n-th of an app's parts, voices or tracks, each a hue the golden
 * angle (137.5°) on from the last, from a blue, so any few neighbours are far apart and the colour of a group never
 * depends on how many there are; at one saturation and lightness, so none outshines another.
 */
export function groupHex(group: number): string {
  const hue = (((210 + Math.max(0, Math.floor(group)) * 137.508) % 360) + 360) % 360;
  return (
    '#' +
    hslRgb(hue, 70, 62)
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** `#rrggbb` for a pitch's colour. */
export function pitchHex(midi: number, form: 'stepped' | 'smooth' = 'stepped'): string {
  const { hue, s, l } = pitchColour(midi, form);
  return (
    '#' +
    hslRgb(hue, s, l)
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** A frequency's MIDI number (fractional), at `a4` Hz for A4 (the notes contract: 440). */
export const midiOf = (hz: number, a4 = 440): number => 69 + 12 * Math.log2(hz / a4);

/**
 * A table of colours across a pitch range, `steps` entries of RGB from `low` to `high` (MIDI numbers), so a view
 * colours a band or a row by looking it up rather than converting it every frame.
 */
export function pitchTable(low: number, high: number, steps: number, form: 'stepped' | 'smooth' = 'smooth'): Uint8ClampedArray {
  const table = new Uint8ClampedArray(steps * 3);
  for (let i = 0; i < steps; i++) {
    const { hue, s, l } = pitchColour(low + ((high - low) * i) / Math.max(1, steps - 1), form);
    table.set(hslRgb(hue, s, l), i * 3);
  }
  return table;
}
