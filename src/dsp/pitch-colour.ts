// A pitch's colour, by the hub's pitch-colour contract, version 2 (yggi/music-commons contracts/pitch-colour, pull
// request #96 @ 5d910a9): a point in OKLCH whose hue is the pitch class (30 degrees a semitone, C at 0), whose
// lightness is the octave alone (C4 to B4 at 0.72, 0.075 an octave) and whose chroma is the most vivid sRGB shows
// there. A pitch is a MIDI number (C4 = 60, fractional allowed); a frequency goes through `midiOf`.

/** The ring: an angle on it is an OKLCH hue, C at 0, a semitone 30 degrees. */
export const PITCH_RING = { degreesPerSemitone: 30, cAt: 0 } as const;
/** Lightness by octave (0 from C4 to B4): OKLCH L, 0.72 at the fourth, 0.075 an octave, within 0.30 and 0.92. */
export const PITCH_LIGHT = { at: 0.72, perOctave: 0.075, min: 0.3, max: 0.92 } as const;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A pitch class's hue in degrees (fractional allowed): 30 a semitone from C at 0. */
export const pitchHue = (pitchClass: number): number => mod(PITCH_RING.cAt + PITCH_RING.degreesPerSemitone * mod(pitchClass, 12), 360);

/** OKLCH lightness for `octave` octaves from the fourth: 0.72 there, lighter above, darker below. */
export const pitchLight = (octave: number): number => Math.min(PITCH_LIGHT.max, Math.max(PITCH_LIGHT.min, PITCH_LIGHT.at + PITCH_LIGHT.perOctave * octave));

// OKLab (Björn Ottosson, 2020) back to linear sRGB: Lab to LMS', cubed, LMS to RGB.
const LMS_OF_LAB = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
] as const;
const RGB_OF_LMS = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
] as const;
const times = (m: readonly (readonly number[])[], v: readonly number[]) => m.map((r) => r[0]! * v[0]! + r[1]! * v[1]! + r[2]! * v[2]!);

/** OKLCH (lightness 0 to 1, chroma, hue in degrees) to linear sRGB, unclamped. */
export function oklchLinear(L: number, C: number, hue: number): number[] {
  const r = (hue * Math.PI) / 180;
  return times(
    RGB_OF_LMS,
    times(LMS_OF_LAB, [L, C * Math.cos(r), C * Math.sin(r)]).map((x) => x ** 3),
  );
}

/** The most vivid chroma sRGB shows at lightness `L` and `hue`: every linear channel in [0, 1], by bisection to 1e-7. */
export function maxChroma(L: number, hue: number): number {
  let lo = 0;
  let hi = 0.5;
  while (hi - lo > 1e-7) {
    const mid = (lo + hi) / 2;
    if (oklchLinear(L, mid, hue).every((x) => x >= 0 && x <= 1)) lo = mid;
    else hi = mid;
  }
  return lo;
}

const encode = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
};

/** OKLCH to sRGB channels 0 to 255, each linear channel clamped to [0, 1]. */
export const oklchRgb = (L: number, C: number, hue: number): [number, number, number] => {
  const [r, g, b] = oklchLinear(L, C, hue).map(encode);
  return [r!, g!, b!];
};

export interface PitchColour {
  /** Degrees. */
  readonly hue: number;
  /** OKLCH lightness, 0 to 1. */
  readonly L: number;
  /** OKLCH chroma. */
  readonly C: number;
}

/**
 * A pitch's colour. Stepped (the default) for notes: the octave is whole, C4 to B4 is 0. Smooth for a continuous
 * axis such as a spectrum's: the octave runs on with the pitch, so no seam is drawn at each C.
 */
export function pitchColour(midi: number, form: 'stepped' | 'smooth' = 'stepped'): PitchColour {
  const octave = form === 'smooth' ? (midi - 60) / 12 : Math.floor(midi / 12) - 5;
  const hue = pitchHue(midi);
  const L = pitchLight(octave);
  return { hue, L, C: maxChroma(L, hue) };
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
  const { hue, L, C } = pitchColour(midi, form);
  return (
    '#' +
    oklchRgb(L, C, hue)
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
    const { hue, L, C } = pitchColour(low + ((high - low) * i) / Math.max(1, steps - 1), form);
    table.set(oklchRgb(L, C, hue), i * 3);
  }
  return table;
}
