import { describe, expect, it } from 'vitest';
import { CUT, FULL, Phosphor, phosphorTable } from './phosphor';

/** A Lissajous of `p:q` at 0 cents, `points` of it, centred in a w × w box: a still figure, retraced every turn. */
function figure(p: number, q: number, w: number, points = 420, turn = 0): Float32Array {
  const xy = new Float32Array(points * 2);
  for (let i = 0; i < points; i++) {
    const t = turn + (i / points) * 2 * Math.PI;
    xy[i * 2] = w / 2 + 0.43 * w * Math.sin(q * t);
    xy[i * 2 + 1] = w / 2 - 0.43 * w * Math.sin(p * t + 0.3);
  }
  return xy;
}

const TABLE = phosphorTable([0, 0, 0], [168, 101, 10], [255, 242, 214]);

describe('a figure kept as floats', () => {
  it('leaves no residue: a still 3:2, drawn for 2 s, is dark everywhere 10 τ after it stops', () => {
    const w = 400;
    const tau = 700;
    const memory = new Phosphor(w, w);
    const out = new Uint8ClampedArray(w * w * 4);
    for (let f = 0; f < 120; f++) {
      memory.fade(1000 / 60, tau);
      memory.trace(figure(3, 2, w, 420, f * 0.1), 420, 1);
      memory.colour(out, TABLE);
    }
    expect(memory.data.reduce((a, v) => Math.max(a, v), 0)).toBe(FULL); // the figure saturates where it crosses itself
    for (let t = 0; t < 10 * tau; t += 1000 / 60) {
      memory.fade(1000 / 60, tau);
      memory.colour(out, TABLE);
    }
    expect(memory.lit).toBe(false);
    expect(memory.data.every((v) => v === 0)).toBe(true);
    // every pixel transparent: what the canvas shows there is the face
    let shown = 0;
    for (let i = 3; i < out.length; i += 4) shown += out[i]!;
    expect(shown).toBe(0);
  });

  it('cuts a pixel to dark below CUT rather than fading it for ever', () => {
    const memory = new Phosphor(8, 8);
    memory.trace(Float32Array.of(4, 4, 4, 4), 2, CUT * 1.5);
    memory.fade(10, 1000);
    expect(Math.max(...memory.data)).toBeGreaterThan(0);
    memory.fade(500, 1000);
    expect(Math.max(...memory.data)).toBe(0);
  });

  it('glows where the beam dwells: a short segment lights its pixels more than a long one, by the root of their lengths', () => {
    const memory = new Phosphor(200, 20);
    memory.trace(Float32Array.of(10, 10, 20, 10), 2, 1); // 10 px
    memory.trace(Float32Array.of(50, 10, 150, 10), 2, 1); // 100 px, the same time
    const at = (x: number) => memory.data[10 * 200 + x]!;
    expect(at(15) / at(100)).toBeCloseTo(Math.sqrt(10), 1);
  });

  it('writes light as alpha: none where dark, a full pixel near opaque, on a dark look and on ink', () => {
    for (const ink of [false, true]) {
      const memory = new Phosphor(4, 1);
      memory.trace(Float32Array.of(1, 0), 1, FULL, [1, 0]);
      const out = new Uint8ClampedArray(16);
      memory.colour(out, ink ? phosphorTable([255, 255, 255], [125, 135, 148], [27, 35, 48]) : TABLE, undefined, ink);
      expect(out[3]).toBe(0);
      expect(out[4 + 3]).toBeGreaterThan(200);
    }
  });

  it('carries the figure on from the last head, with no gap', () => {
    const memory = new Phosphor(100, 10);
    memory.trace(Float32Array.of(30, 5), 1, 1, [10, 5]);
    for (let x = 11; x < 30; x++) expect(memory.data[5 * 100 + x]).toBeGreaterThan(0);
  });

  it('colours a p7 flash over its tail', () => {
    const tail = new Phosphor(4, 1);
    const flash = new Phosphor(4, 1);
    tail.trace(Float32Array.of(1, 0), 1, 1, [1, 0]);
    flash.trace(Float32Array.of(1, 0), 1, 1, [1, 0]);
    const alone = new Uint8ClampedArray(16);
    const both = new Uint8ClampedArray(16);
    const blue = phosphorTable([0, 0, 0], [40, 80, 255], [200, 220, 255]);
    tail.colour(alone, TABLE);
    tail.colour(both, TABLE, { memory: flash, table: blue });
    // the flash adds blue light: the pixel is brighter (more alpha) and bluer
    expect(both[4 + 3]).toBeGreaterThanOrEqual(alone[4 + 3]!);
    expect(both[4 + 2]! / both[4]!).toBeGreaterThan(alone[4 + 2]! / alone[4]!);
  });
});
