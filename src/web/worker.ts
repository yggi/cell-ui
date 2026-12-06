// The one analysis worker (decision 004) and its client: a take is sent once, in slices of a second (copied and
// transferred, so the page keeps its own), and a view asks for its spectrogram, or its scalogram, through a `Requester` of its own,
// which cancels what it asked before: one request in flight a widget, the latest wins. Where no worker can be
// made, the same job runs on the page a few milliseconds at a time.

import { gridJob, gridShape, type GridOptions } from '../dsp/cwt';
import { lookPitch } from '../dsp/tuning';
import type { Spectrogram } from '../dsp/spectrogram';

export type ToAnalysis =
  | { type: 'take'; take: number; length: number; rate: number }
  | { type: 'samples'; take: number; offset: number; data: Float32Array }
  | { type: 'drop'; take: number }
  | { type: 'spectrogram'; req: number; take: number; options: GridOptions }
  | { type: 'cancel'; req: number }
  | { type: 'pitch'; req: number; rate: number; data: Float32Array };

export type FromAnalysis = { type: 'columns'; req: number; from: number; to: number; levels: Uint8Array } | { type: 'pitch'; req: number; hz: number; clarity: number };

/** A take's channel as the worker reads it. */
export interface Channel {
  readonly samples: Float32Array;
  readonly sampleRate: number;
}

/** A spectrogram as it fills: called with each new state, the last when `ready` is `columns`. */
export type OnSpectrogram = (grid: Spectrogram) => void;

/** Seconds of samples sent a task: 10 s is 1.9 MB copied, about a millisecond. */
const SLICE_S = 10;
/** The fallback's slice of the page's time, ms. */
const BUDGET_MS = 8;

let shared: Analysis | undefined;

/** The page's one analysis worker, made when a view first needs it. */
export function analysis(): Analysis {
  return (shared ??= new Analysis());
}

export class Analysis {
  private readonly worker: Worker | undefined;
  private readonly sent = new WeakMap<Float32Array, number>();
  private readonly listeners = new Map<number, (m: FromAnalysis) => void>();
  private next = 1;

  constructor(worker?: Worker | null) {
    if (worker === undefined)
      try {
        worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      } catch {
        worker = null;
      }
    this.worker = worker ?? undefined;
    if (this.worker) this.worker.onmessage = (e: MessageEvent<FromAnalysis>) => this.listeners.get(e.data.req)?.(e.data);
  }

  /** Whether the work runs off the page. */
  get offPage(): boolean {
    return !!this.worker;
  }

  /**
   * A look's pitch, worked out off the page (the tuner's, yggi/cell-ui#12): `data` is handed over, so it is empty after;
   * where there is no worker, on the page.
   */
  pitch(data: Float32Array, rate: number): Promise<{ hz: number; clarity: number } | undefined> {
    if (!this.worker) return Promise.resolve(lookPitch(data, rate));
    const req = this.next++;
    return new Promise((resolve) => {
      this.listeners.set(req, (m) => {
        this.listeners.delete(req);
        resolve(m.type === 'pitch' && m.hz > 0 ? { hz: m.hz, clarity: m.clarity } : undefined);
      });
      this.worker!.postMessage({ type: 'pitch', req, rate, data } satisfies ToAnalysis, [data.buffer]);
    });
  }

  /** A handle a view asks through: each request cancels its last. */
  requester(): Requester {
    return new Requester(this);
  }

  /** @internal Start a spectrogram; returns how to cancel it. */
  start(channel: Channel, options: GridOptions, on: OnSpectrogram): () => void {
    const shape = gridShape(channel.samples.length, channel.sampleRate, options);
    const levels = new Uint8Array(shape.columns * shape.bands);
    let ready = 0;
    const report = () => on({ ...shape, levels, ready });
    if (!this.worker)
      return this.onPage(channel, options, (from, to, job) => (levels.set(job.levels.subarray(from * shape.bands, to * shape.bands), from * shape.bands), (ready = to), report()));
    const take = this.send(channel);
    const req = this.next++;
    this.listeners.set(req, (m) => {
      if (m.type !== 'columns') return;
      levels.set(m.levels, m.from * shape.bands);
      ready = m.to;
      if (ready >= shape.columns) this.listeners.delete(req);
      report();
    });
    this.worker.postMessage({ type: 'spectrogram', req, take, options } satisfies ToAnalysis);
    return () => {
      if (!this.listeners.delete(req)) return;
      this.worker!.postMessage({ type: 'cancel', req } satisfies ToAnalysis);
    };
  }

  /** The take's id in the worker, sending it first, a slice a task, when it has not been sent. */
  private send(channel: Channel): number {
    let take = this.sent.get(channel.samples);
    if (take) return take;
    take = this.next++;
    this.sent.set(channel.samples, take);
    const worker = this.worker!;
    const { samples, sampleRate } = channel;
    worker.postMessage({ type: 'take', take, length: samples.length, rate: sampleRate } satisfies ToAnalysis);
    const slice = SLICE_S * sampleRate;
    const post = (offset: number) => {
      const data = samples.slice(offset, offset + slice);
      worker.postMessage({ type: 'samples', take: take!, offset, data } satisfies ToAnalysis, [data.buffer]);
      if (offset + slice < samples.length) setTimeout(() => post(offset + slice), 0);
    };
    post(0);
    return take;
  }

  /** The job on the page, `BUDGET_MS` a task. */
  private onPage(channel: Channel, options: GridOptions, each: (from: number, to: number, job: ReturnType<typeof gridJob>) => void): () => void {
    const job = gridJob(channel.samples, channel.sampleRate, options);
    let stopped = false;
    const run = () => {
      if (stopped) return;
      const t0 = performance.now();
      const from = job.done;
      while (!job.complete && performance.now() - t0 < BUDGET_MS) job.step(8);
      each(from, job.done, job);
      if (!job.complete) setTimeout(run, 0);
    };
    setTimeout(run, 0);
    return () => (stopped = true);
  }
}

/** One view's requests: a new one cancels the last, so only the latest is computed. */
export class Requester {
  private cancel: (() => void) | undefined;
  constructor(private readonly analysis: Analysis) {}

  spectrogram(channel: Channel, options: GridOptions, on: OnSpectrogram): void {
    this.stop();
    this.cancel = this.analysis.start(channel, options, on);
  }

  stop(): void {
    this.cancel?.();
    this.cancel = undefined;
  }
}
