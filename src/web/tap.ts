// Decision 002's sources for live audio: a tap is read when a view draws (pull, never push: decision 004), so a
// skipped frame queues nothing. `micTap` is adapted from yggi/jambot apps/web/src/tune/mic.ts @ cd60e46.

/** Live samples, newest last. */
export interface Tap {
  readonly sampleRate: number;
  readonly channels: number;
  /** Fill `out` with the newest `out.length` samples of `channel` (0 by default), oldest first. */
  read(out: Float32Array<ArrayBuffer>, channel?: number): void;
}

/** The most an analyser keeps: 32768 samples, 0.68 s at 48 kHz. */
export const HELD = 32768;

/** A tap on any node of a graph, through analysers that feed nothing, one a channel. */
export function analyserTap(node: AudioNode, channels = 1): Tap & { stop(): void } {
  const context = node.context;
  const analysers = Array.from({ length: channels }, () => {
    const a = context.createAnalyser();
    a.fftSize = HELD;
    return a;
  });
  let splitter: ChannelSplitterNode | undefined;
  if (channels === 1) node.connect(analysers[0]!);
  else {
    splitter = context.createChannelSplitter(channels);
    node.connect(splitter);
    analysers.forEach((a, i) => splitter!.connect(a, i));
  }
  const held = new Float32Array(HELD);
  return {
    sampleRate: context.sampleRate,
    channels,
    read(out, channel = 0) {
      const a = analysers[channel]!;
      if (out.length >= HELD) a.getFloatTimeDomainData(out.subarray(out.length - HELD));
      else {
        a.getFloatTimeDomainData(held);
        out.set(held.subarray(HELD - out.length));
      }
    },
    stop() {
      if (splitter) node.disconnect(splitter);
      else node.disconnect(analysers[0]!);
    },
  };
}

/** A take as a tap: the samples just before its playhead (`at()`, seconds), zeros outside the take. */
export function bufferTap(channels: readonly Float32Array[], sampleRate: number, at: () => number): Tap {
  return {
    sampleRate,
    channels: channels.length,
    read(out, channel = 0) {
      const data = channels[channel] ?? channels[0]!;
      const end = Math.round(at() * sampleRate);
      for (let i = 0; i < out.length; i++) {
        const k = end - out.length + i;
        out[i] = k >= 0 && k < data.length ? data[k]! : 0;
      }
    },
  };
}

/** A tap computed from time: `sample(t, channel)` at each sample up to `now()` (seconds); the demo's and the tests'. */
export function functionTap(sampleRate: number, channels: number, sample: (t: number, channel: number) => number, now: () => number = () => performance.now() / 1000): Tap {
  return {
    sampleRate,
    channels,
    read(out, channel = 0) {
      const end = Math.floor(now() * sampleRate);
      for (let i = 0; i < out.length; i++) out[i] = sample((end - out.length + i) / sampleRate, channel);
    },
  };
}

/** An open input. */
export interface Mic {
  readonly tap: Tap;
  /** What the device calls itself. */
  readonly label: string;
  /** Where the sound is in the audio graph, for a recorder to take it from. */
  readonly context: AudioContext;
  readonly node: AudioNode;
  /** Let go of the device. */
  stop(): void;
}

/** An input device the person can choose. */
export interface InputDevice {
  id: string;
  label: string;
}

/** The person (or their browser) said no to the microphone. */
export class MicDenied extends Error {
  constructor() {
    super('the microphone is blocked');
    this.name = 'MicDenied';
  }
}

/**
 * The microphone or a line in, as the instrument makes it: no echo cancelling, no noise suppression, no gain
 * control, each of which would change the level a meter is there to read. Heard through analysers, never played.
 */
export async function micTap(deviceId?: string, channels = 1): Promise<Mic> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: channels,
        ...(deviceId === undefined ? {} : { deviceId: { exact: deviceId } }),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') throw new MicDenied();
    throw error;
  }
  const context = new AudioContext();
  const node = context.createMediaStreamSource(stream);
  const tap = analyserTap(node, channels);
  await context.resume();
  return {
    tap,
    label: stream.getAudioTracks()[0]?.label ?? '',
    context,
    node,
    stop() {
      tap.stop();
      for (const track of stream.getTracks()) track.stop();
      void context.close();
    },
  };
}

/** The inputs there are; a browser names them only once the person has allowed one. */
export async function inputDevices(): Promise<InputDevice[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'audioinput').map((d, i) => ({ id: d.deviceId, label: d.label || `Input ${i + 1}` }));
}
