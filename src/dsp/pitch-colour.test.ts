// The hub's pitch-colour contract, version 1, run over its vectors (copied with their `lifted` header).
import { describe, expect, it } from 'vitest';
import file from './pitch-colour.vectors.json';
import { PITCH_HUES, hslRgb, midiOf, pitchColour, pitchHex, pitchTable } from './pitch-colour';

const close = (a: number, b: number) => Math.abs(a - b) <= 0.001;
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe('pitch-colour v1', () => {
  it('is the version the vectors are', () => {
    expect([file.contract, file.version]).toEqual(['pitch-colour', 1]);
    expect(Object.values(PITCH_HUES)).toEqual(Object.values(file.hues));
  });

  it('meets every vector, stepped and smooth', () => {
    const missed: number[] = [];
    for (const v of file.vectors) {
      const stepped = pitchColour(v.midi);
      const smooth = pitchColour(v.midi, 'smooth');
      const ok =
        close(stepped.hue, v.hue) &&
        close(stepped.s, v.s) &&
        close(stepped.l, v.l) &&
        close(smooth.s, v.smoothS) &&
        close(smooth.l, v.smoothL) &&
        channels(pitchHex(v.midi)).every((c, i) => Math.abs(c - channels(v.hex)[i]!) <= 1) &&
        channels(pitchHex(v.midi, 'smooth')).every((c, i) => Math.abs(c - channels(v.smoothHex)[i]!) <= 1);
      if (!ok) missed.push(v.midi);
    }
    expect(file.vectors.length).toBe(164);
    expect(missed).toEqual([]);
  });

  it('reads a frequency through A4 = 440', () => {
    expect(midiOf(440)).toBe(69);
    expect(close(midiOf(261.6256), 60)).toBe(true);
  });

  it('tables a range as the colours it would compute', () => {
    const table = pitchTable(24, 108, 85);
    for (const i of [0, 36, 45, 84])
      expect([...table.slice(i * 3, i * 3 + 3)]).toEqual(hslRgb(pitchColour(24 + i, 'smooth').hue, pitchColour(24 + i, 'smooth').s, pitchColour(24 + i, 'smooth').l));
  });
});
