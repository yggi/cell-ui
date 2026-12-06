import { describe, expect, it } from 'vitest';
import { scalogramOf } from '../dsp/cwt';
import { sine } from '../dsp/signals';
import { spectrogramOf, type Spectrogram } from '../dsp/spectrogram';
import { Analysis } from './worker';

const RATE = 48000;
const until = (done: () => boolean) =>
  new Promise<void>((resolve) => {
    const poll = () => (done() ? resolve() : setTimeout(poll, 1));
    poll();
  });

describe('the analysis client, with no worker', () => {
  const channel = { samples: Float32Array.from(sine(440, RATE * 2, RATE, { amplitude: 0.5 })), sampleRate: RATE };

  it('fills a spectrogram a slice at a time, ending equal to the whole', async () => {
    const a = new Analysis(null);
    expect(a.offPage).toBe(false);
    const states: number[] = [];
    let last: Spectrogram | undefined;
    a.requester().spectrogram(channel, {}, (g) => (states.push(g.ready), (last = g)));
    await until(() => !!last && last.ready === last.columns);
    expect(states).toEqual([...states].sort((x, y) => x - y));
    expect(last!.levels).toEqual(spectrogramOf(channel.samples, RATE).levels);
  });

  it('fills a scalogram when asked for the wavelets, ending equal to the whole', async () => {
    const a = new Analysis(null);
    let last: Spectrogram | undefined;
    a.requester().spectrogram(channel, { transform: 'wavelet' }, (g) => (last = g));
    await until(() => !!last && last.ready === last.columns);
    expect(last!.levels).toEqual(scalogramOf(channel.samples, RATE).levels);
  });

  it('computes only the latest of a view’s requests', async () => {
    const a = new Analysis(null);
    const r = a.requester();
    const seen: number[] = [];
    r.spectrogram(channel, { maxColumns: 64 }, () => seen.push(1));
    let done = false;
    r.spectrogram(channel, { maxColumns: 32 }, (g) => (seen.push(2), (done = g.ready === g.columns)));
    await until(() => done);
    expect(seen.every((s) => s === 2)).toBe(true);
  });
});

describe('a tuner’s look, with no worker (#12)', () => {
  it('reads the pitch of a look’s samples on the page', async () => {
    const a = new Analysis(null);
    const data = Float32Array.from(sine(110, 16384, RATE, { amplitude: 0.5 }));
    const p = await a.pitch(data, RATE);
    expect(Math.abs(1200 * Math.log2(p!.hz / 110))).toBeLessThan(1);
    expect(await a.pitch(new Float32Array(16384), RATE)).toBeUndefined();
  });
});
