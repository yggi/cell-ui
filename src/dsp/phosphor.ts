// Decision 003's memory for a figure: a phosphor kept as floats, faded by exp(-dt/τ) and cut to zero below a floor,
// so a figure leaves no residue (an 8-bit canvas faded by alpha stalls short of zero and keeps ghosts). The beam
// deposits light by dwell: it spends the same time on each segment, so a short segment glows and a long one is faint,
// as a tube's turning points do. Pure: a buffer and its arithmetic; colouring it is a table the renderer gives.

/** Below this a pixel is dark, exactly: what makes "no residue" true rather than nearly. */
export const CUT = 1 / 512;

/** The most light a pixel holds: twice the colour table's end, and 4·e⁻¹⁰ is under CUT, so 10 τ always darkens it. */
export const FULL = 4;

/** The largest side a figure's memory keeps, px (decision 003: up to 512 × 512). */
export const MEMORY_SIDE = 512;

export class Phosphor {
  readonly data: Float32Array;
  /** The rows that may hold light, so fading and colouring skip the dark ones. */
  private top: number;
  private bottom: number;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Float32Array(w * h);
    this.top = h;
    this.bottom = -1;
  }

  /** Whether any pixel holds light. */
  get lit(): boolean {
    return this.bottom >= this.top;
  }

  /** Fade by `dt` ms at a time constant of `tau` ms; a pixel under CUT goes dark. */
  fade(dt: number, tau: number): void {
    if (!this.lit) return;
    const k = tau > 0 ? Math.exp(-dt / tau) : 0;
    const d = this.data;
    let top = this.h;
    let bottom = -1;
    for (let y = this.top; y <= this.bottom; y++) {
      let any = false;
      for (let i = y * this.w, end = i + this.w; i < end; i++) {
        const v = d[i]!;
        if (v === 0) continue;
        const f = v * k;
        if (f < CUT) d[i] = 0;
        else ((d[i] = f), (any = true));
      }
      if (any) ((top = Math.min(top, y)), (bottom = y));
    }
    this.top = top;
    this.bottom = bottom;
  }

  /** Light deposited at (x, y), px, spread over the four pixels it lies between. */
  private splat(x: number, y: number, e: number): void {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const w = this.w;
    const d = this.data;
    for (const [dx, dy, k] of [
      [0, 0, (1 - fx) * (1 - fy)],
      [1, 0, fx * (1 - fy)],
      [0, 1, (1 - fx) * fy],
      [1, 1, fx * fy],
    ] as const) {
      const px = x0 + dx;
      const py = y0 + dy;
      if (px < 0 || py < 0 || px >= w || py >= this.h || k === 0) continue;
      d[py * w + px] = Math.min(FULL, d[py * w + px]! + e * k);
      if (py < this.top) this.top = py;
      if (py > this.bottom) this.bottom = py;
    }
  }

  /**
   * The beam drawn along points `xy` (x, y pairs, px, `n` of them, `from` the head the last call ended on when the
   * figure goes on), each segment given `energy`: spread along its length, so a pixel of a short segment gets more.
   */
  trace(xy: Float32Array, n: number, energy: number, from?: readonly [number, number]): void {
    let px = from ? from[0] : xy[0]!;
    let py = from ? from[1] : xy[1]!;
    for (let i = from ? 0 : 1; i < n; i++) {
      const x = xy[i * 2]!;
      const y = xy[i * 2 + 1]!;
      const len = Math.hypot(x - px, y - py);
      const steps = Math.max(1, Math.ceil(len));
      // A segment's light is its time, the same for each, spread along it: a pixel of a short one gets more. Spread
      // as the root of the length rather than the length, so a fast stroke dims without vanishing.
      const e = energy / Math.sqrt(Math.max(1, len));
      for (let s = 1; s <= steps; s++) this.splat(px + ((x - px) * s) / steps, py + ((y - py) * s) / steps, e);
      px = x;
      py = y;
    }
  }

  /** The rows `colour` last wrote light to, so the next call clears them if they went dark. */
  private shown: [number, number] = [0, -1];

  /**
   * The memory coloured into `out` (RGBA, w × h, kept by the caller between calls): a pixel's light `v` as `table`'s
   * entry `min(255, v × 128)`, so 1 is the table's middle and 2 its end; an `over` phosphor's light added on top
   * through `overTable` (p7's flash), the light written as alpha against black (`ink`: against white). Only rows lit
   * now or at the last call are written, dark ones transparent;
   * returns the rows written, `[top, bottom]` (none when bottom < top), for the caller to upload.
   */
  colour(out: Uint8ClampedArray, table: Uint8ClampedArray, over?: { memory: Phosphor; table: Uint8ClampedArray }, ink = false): [number, number] {
    const d = this.data;
    const o = over?.memory.data;
    const ot = over?.table;
    const top = Math.min(this.top, over ? over.memory.top : this.h);
    const bottom = Math.max(this.bottom, over ? over.memory.bottom : -1);
    const from = Math.min(top, this.shown[0]);
    const to = Math.max(bottom, this.shown[1]);
    for (let y = from; y <= to; y++) {
      const lit = y >= top && y <= bottom;
      for (let i = y * this.w, end = i + this.w; i < end; i++) {
        const j = i * 4;
        if (!lit || (d[i] === 0 && (!o || o[i] === 0))) {
          out[j + 3] = 0;
          continue;
        }
        const k = Math.min(255, (d[i]! * 128) | 0) * 3;
        let r = table[k]!;
        let g = table[k + 1]!;
        let b = table[k + 2]!;
        if (o && ot) {
          const q = Math.min(255, (o[i]! * 128) | 0) * 3;
          r = Math.min(255, r + ot[q]!);
          g = Math.min(255, g + ot[q + 1]!);
          b = Math.min(255, b + ot[q + 2]!);
        }
        // Light as alpha, so the memory lies over the face as light does (and a glow round it follows the light):
        // on a dark look the brightest channel, on ink the darkest, the colour unpremultiplied by it.
        if (ink) {
          const a = 255 - Math.min(r, g, b);
          if (a === 0) {
            out[j + 3] = 0;
            continue;
          }
          const k2 = 255 / a;
          out[j] = 255 - (255 - r) * k2;
          out[j + 1] = 255 - (255 - g) * k2;
          out[j + 2] = 255 - (255 - b) * k2;
          out[j + 3] = a;
        } else {
          const a = Math.max(r, g, b);
          if (a === 0) {
            out[j + 3] = 0;
            continue;
          }
          const k2 = 255 / a;
          out[j] = r * k2;
          out[j + 1] = g * k2;
          out[j + 2] = b * k2;
          out[j + 3] = a;
        }
      }
    }
    this.shown = [top, bottom];
    return [from, to];
  }

  clear(): void {
    this.data.fill(0);
    this.top = this.h;
    this.bottom = -1;
  }
}

/**
 * A phosphor's colours, 256 entries of RGB: from `dark` at no light through `glow` (a remembered trace) at 1 to
 * `hot` (the beam's core) at 2. On a dark look `dark` is black, which `screen` leaves as the face; on `ink`, white;
 * a pixel with no light at all is transparent whatever the table says.
 */
export function phosphorTable(dark: readonly number[], glow: readonly number[], hot: readonly number[]): Uint8ClampedArray {
  const t = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const v = i / 128;
    for (let c = 0; c < 3; c++) {
      // the first half eased in, so faint light reads as afterglow rather than as fog
      const a = v <= 1 ? dark[c]! + (glow[c]! - dark[c]!) * v ** 0.7 : glow[c]! + (hot[c]! - glow[c]!) * (v - 1);
      t[i * 3 + c] = a;
    }
  }
  return t;
}
