// A 256-entry colour table from a ramp's stops, interpolated in OKLab (decision 003): after quintenzirkel
// src/4-ink/waterfall.js `WF_LUT` @ 5166260 and jambot apps/web/src/tune/waterfall.ts `shade` @ cd60e46, which
// interpolate in RGB. OKLab from Björn Ottosson's published matrices (2020).

/** The default stops: magma-like, from black through deep blue, magenta and orange to pale yellow. */
export const MAGMA = ['#000004', '#3b0f70', '#8c2981', '#de4968', '#fcfdbf'] as const;

const toLinear = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => 255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));

/** sRGB (0–255 a channel) to OKLab. */
export function oklab([r, g, b]: readonly number[]): [number, number, number] {
  const R = toLinear(r!);
  const G = toLinear(g!);
  const B = toLinear(b!);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** OKLab to sRGB (0–255 a channel, clamped, unrounded). */
export function srgb([L, A, B]: readonly number[]): [number, number, number] {
  const l = (L! + 0.3963377774 * A! + 0.2158037573 * B!) ** 3;
  const m = (L! - 0.1055613458 * A! - 0.0638541728 * B!) ** 3;
  const s = (L! - 0.0894841775 * A! - 1.291485548 * B!) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** `#rrggbb` (or `#rgb`) as three channels, 0–255. */
export function rgbOf(hex: string): [number, number, number] {
  const h = hex.trim().replace(/^#/, '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`not a colour: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

/** The ramp through `stops`, evenly spaced, as `size` RGB triples (0 the quietest), interpolated in OKLab. */
export function rampTable(stops: readonly string[] = MAGMA, size = 256): Uint8ClampedArray {
  if (stops.length < 2) throw new Error('a ramp needs two stops');
  const labs = stops.map((s) => oklab(rgbOf(s)));
  const out = new Uint8ClampedArray(size * 3);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * (labs.length - 1);
    const k = Math.min(labs.length - 2, Math.floor(x));
    const u = x - k;
    const a = labs[k]!;
    const b = labs[k + 1]!;
    const c = srgb([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]);
    out[i * 3] = Math.round(c[0]);
    out[i * 3 + 1] = Math.round(c[1]);
    out[i * 3 + 2] = Math.round(c[2]);
  }
  return out;
}
