// The hub's pitch-colour contract, version 2, run over its vectors (copied with their `lifted` header).
import { describe, expect, it } from 'vitest';
import file from './pitch-colour.vectors.json';
import { PITCH_LIGHT, PITCH_RING, midiOf, oklchRgb, pitchColour, pitchHex, pitchTable } from './pitch-colour';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const near = (hex: string, want: string) => channels(hex).every((c, i) => Math.abs(c - channels(want)[i]!) <= 1);

describe('pitch-colour v2', () => {
  it('is the version the vectors are', () => {
    expect([file.contract, file.version]).toEqual(['pitch-colour', 2]);
    expect(PITCH_RING).toEqual(file.ring);
    expect(PITCH_LIGHT).toEqual(file.light);
  });

  it('meets every vector, stepped and smooth', () => {
    const missed: number[] = [];
    for (const v of file.vectors) {
      const stepped = pitchColour(v.midi);
      const smooth = pitchColour(v.midi, 'smooth');
      const ok =
        stepped.hue === v.hue &&
        Math.abs(stepped.L - v.L) <= 0.001 &&
        Math.abs(stepped.C - v.C) <= 0.002 &&
        Math.abs(smooth.L - v.smoothL) <= 0.001 &&
        Math.abs(smooth.C - v.smoothC) <= 0.002 &&
        near(pitchHex(v.midi), v.hex) &&
        near(pitchHex(v.midi, 'smooth'), v.smoothHex);
      if (!ok) missed.push(v.midi);
    }
    expect(file.vectors.length).toBe(164);
    expect(missed).toEqual([]);
  });

  it('reads a frequency through A4 = 440', () => {
    expect(midiOf(440)).toBe(69);
    expect(Math.abs(midiOf(261.6256) - 60)).toBeLessThan(0.001);
  });

  it('tables a range as the colours it would compute', () => {
    const table = pitchTable(24, 108, 85);
    for (const i of [0, 36, 45, 84]) {
      const { hue, L, C } = pitchColour(24 + i, 'smooth');
      expect([...table.slice(i * 3, i * 3 + 3)]).toEqual(oklchRgb(L, C, hue));
    }
  });
});
