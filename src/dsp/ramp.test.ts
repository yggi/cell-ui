import { describe, expect, it } from 'vitest';
import { MAGMA, oklab, rampTable, rgbOf, srgb } from './ramp';

describe('ramp', () => {
  it('reads hex colours, long and short', () => {
    expect(rgbOf('#ffb224')).toEqual([255, 178, 36]);
    expect(rgbOf('#fff')).toEqual([255, 255, 255]);
    expect(() => rgbOf('amber')).toThrow();
  });

  it('round-trips sRGB through OKLab', () => {
    for (const c of [
      [0, 0, 0],
      [255, 255, 255],
      [222, 73, 104],
      [59, 15, 112],
    ])
      srgb(oklab(c)).forEach((v, i) => expect(Math.abs(v - c[i]!)).toBeLessThan(0.01));
  });

  it('begins and ends on its stops and passes through each', () => {
    const t = rampTable(MAGMA);
    expect([...t.slice(0, 3)]).toEqual(rgbOf(MAGMA[0]));
    expect([...t.slice(255 * 3)]).toEqual(rgbOf(MAGMA[4]));
    const mid = rampTable(['#000000', '#808080', '#ffffff'], 3);
    expect([...mid.slice(3, 6)]).toEqual([128, 128, 128]);
  });

  it('rises in lightness at every step of the default ramp', () => {
    const t = rampTable();
    for (let i = 1; i < 256; i++)
      expect(oklab([t[i * 3]!, t[i * 3 + 1]!, t[i * 3 + 2]!])[0]).toBeGreaterThanOrEqual(oklab([t[i * 3 - 3]!, t[i * 3 - 2]!, t[i * 3 - 1]!])[0] - 0.004);
  });
});
