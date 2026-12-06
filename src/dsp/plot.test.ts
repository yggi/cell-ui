import { describe, expect, it } from 'vitest';
import { PRESETS, check, refusal, type Frame, type PlotSpec } from './plot';

describe('the presets table', () => {
  it('builds a spec for every row, each one accepted', () => {
    expect(Object.keys(PRESETS)).toHaveLength(16); // decision 002's fourteen, and the spectrum's wheel and fold (#7)
    for (const [name, spec] of Object.entries(PRESETS)) expect([name, check(spec)]).toEqual([name, []]);
  });

  it('round-trips every spec through JSON unchanged', () => {
    for (const spec of Object.values(PRESETS)) expect(JSON.parse(JSON.stringify(spec)) as PlotSpec).toEqual(spec);
  });
});

describe('refusals, with a message', () => {
  const timeByFreq: Frame = { x: { dim: 'time', unit: 's' }, y: { dim: 'frequency', unit: 'Hz', log: true }, projection: 'cartesian' };

  it('a spectrum on time against frequency with no z', () => {
    expect(refusal(timeByFreq, { source: 'tap', reading: 'spectrum', mark: 'line' })).toMatch(/level/);
  });

  it('a continuous reading on a circle of fifths', () => {
    const fifths: Frame = { x: { dim: 'frequency', unit: 'midi', wrap: { period: 12, step: 7 } }, y: { dim: 'level', unit: 'dB' }, projection: 'polar' };
    expect(refusal(fifths, { source: 'tap', reading: 'spectrum', mark: 'line' })).toMatch(/chroma/);
    expect(refusal(fifths, { source: 'tap', reading: 'chroma', mark: 'bars' })).toBeUndefined();
  });

  it('events drawn as a line', () => {
    expect(refusal(timeByFreq, { source: 'notes', reading: 'events', mark: 'line' })).toMatch(/rects/);
  });

  it('an unknown reading, and a unit outside its dimension', () => {
    expect(refusal(timeByFreq, { source: 'tap', reading: 'nothing', mark: 'line' })).toMatch(/no reading/);
    expect(refusal({ ...timeByFreq, x: { dim: 'time', unit: 'Hz' } }, { source: 'take', reading: 'peaks', mark: 'band' })).toMatch(/not a unit/);
  });
});
