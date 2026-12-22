import { describe, expect, it } from 'vitest';
import { keyStops } from '../widgets/keys/place';
import { edgeAt, edgeKey } from './zones';

describe('an axis cut into zones (decision 022)', () => {
  it('keeps an edge between its neighbours, a zone never narrower than the least', () => {
    expect(edgeAt([0.3, 0.6], 0, 0.45)).toBe(0.45);
    expect(edgeAt([0.3, 0.6], 0, 0.9, { least: 0.1 })).toBeCloseTo(0.5);
    expect(edgeAt([0.3, 0.6], 1, 0, { least: 0.1 })).toBeCloseTo(0.4);
    expect(edgeAt([0.3], 0, -4, { least: 0.1 })).toBeCloseTo(0.1);
    expect(edgeAt([0.3, 0.31, 0.32], 1, 0.9)).toBe(0.31);
  });

  it('puts an edge on the nearest stop, a stop left to each zone', () => {
    const stops = [0, 0.25, 0.5, 0.75];
    expect(edgeAt([0.5], 0, 0.6, { stops })).toBe(0.5);
    expect(edgeAt([0.5], 0, 0.7, { stops })).toBe(0.75);
    // (the axis's own start is no place for an edge: the zone under it would be empty)
    expect(edgeAt([0.5], 0, 0, { stops })).toBe(0.25);
    expect(edgeAt([0.25, 0.5], 0, 0.9, { stops })).toBe(0.25);
  });

  it('moves by the keys: a step, the next stop, as far as it goes', () => {
    expect(edgeKey([0.5], 0, 'ArrowRight')).toBeCloseTo(0.5 + 1 / 127);
    expect(edgeKey([0.5], 0, 'Home', { least: 0.1 })).toBeCloseTo(0.1);
    expect(edgeKey([0.5], 0, 'a')).toBeUndefined();
    const stops = [0, 0.2, 0.5, 0.9];
    expect(edgeKey([0.5], 0, 'ArrowRight', { stops })).toBe(0.9);
    expect(edgeKey([0.5], 0, 'ArrowLeft', { stops })).toBe(0.2);
    expect(edgeKey([0.9], 0, 'ArrowRight', { stops })).toBe(0.9);
    expect(edgeKey([0.5], 0, 'PageUp', { stops })).toBe(0.9);
    expect(edgeKey([0.5], 0, 'End', { stops })).toBe(0.9);
  });

  it('gives a keyboard’s keys as stops, each where its key starts, ascending', () => {
    const stops = keyStops(48, 72);
    expect(stops).toHaveLength(25);
    expect(stops[0]).toEqual({ note: 48, at: 0 });
    // (C5 the eighth of fifteen white keys)
    expect(stops.find((s) => s.note === 60)!.at).toBeCloseTo(7 / 15);
    for (let i = 1; i < stops.length; i++) expect(stops[i]!.at).toBeGreaterThan(stops[i - 1]!.at);
  });
});
