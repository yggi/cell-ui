// The analysis worker (decision 004): takes held as their samples arrive, spectrograms and scalograms computed over them a few
// columns at a time, each request's columns posted back as they are done, its buffer transferred. A request a
// widget no longer wants is cancelled by its client, so the newest one is the one computed.

import { gridJob } from '../dsp/cwt';
import { lookPitch } from '../dsp/tuning';
import type { FromAnalysis, ToAnalysis } from './worker';

const scope = self as unknown as { postMessage(m: FromAnalysis, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<ToAnalysis>) => void) | null };

interface Held {
  samples: Float32Array;
  received: number;
  rate: number;
}

const takes = new Map<number, Held>();
const jobs = new Map<number, { job: ReturnType<typeof gridJob>; take: Held; sent: number }>();
let scheduled = false;

/** Columns a step: about 15 ms of work, so a cancel or the next samples wait no longer than that. */
const STEP = 48;

function run(): void {
  scheduled = false;
  for (const [req, j] of jobs) {
    j.job.step(STEP, j.take.received);
    const { bands } = j.job.shape;
    if (j.job.done > j.sent && (j.job.done - j.sent >= 256 || j.job.complete || j.take.received < j.take.samples.length)) {
      const levels = j.job.levels.slice(j.sent * bands, j.job.done * bands);
      scope.postMessage({ type: 'columns', req, from: j.sent, to: j.job.done, levels }, [levels.buffer]);
      j.sent = j.job.done;
    }
    if (j.job.complete) jobs.delete(req);
  }
  if (jobs.size) schedule();
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(run, 0);
}

scope.onmessage = ({ data: m }) => {
  switch (m.type) {
    case 'take':
      takes.set(m.take, { samples: new Float32Array(m.length), received: 0, rate: m.rate });
      return;
    case 'samples': {
      const t = takes.get(m.take);
      if (!t) return;
      t.samples.set(m.data, m.offset);
      t.received = Math.max(t.received, m.offset + m.data.length);
      if (jobs.size) schedule();
      return;
    }
    case 'drop':
      takes.delete(m.take);
      return;
    case 'spectrogram': {
      const t = takes.get(m.take);
      if (!t) return;
      jobs.set(m.req, { job: gridJob(t.samples, t.rate, m.options), take: t, sent: 0 });
      schedule();
      return;
    }
    case 'cancel':
      jobs.delete(m.req);
      return;
    case 'pitch': {
      // between a grid job's steps, so a look waits at most one step
      const p = lookPitch(m.data, m.rate);
      scope.postMessage({ type: 'pitch', req: m.req, hz: p?.hz ?? 0, clarity: p?.clarity ?? 0 });
      return;
    }
  }
};
