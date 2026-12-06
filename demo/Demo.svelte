<script lang="ts">
  // Every widget on the test signals of dsp/signals.ts, or the microphone on request: the page contact sheets and
  // the bounds of yggi/cell-ui#6 are measured on.
  import { onMount } from 'svelte';
  import { amplitudeOf, dbOf, rms } from '../src/dsp/level';
  import { harmonic, noise, sum } from '../src/dsp/signals';
  import { onFrames } from '../src/web/frames';
  import { micTap, type Mic, type Tap } from '../src/web/tap';
  import { LevelMeter, Scope, Spectrograph, Spectrum, Waterfall, Waveform } from '../src/widgets';
  import type { TakeState } from '../src/widgets/types';
  import { Gate } from './gate';

  const RATE = 48000;
  // A struck tone every 1.6 s, decaying, over a little noise: something for the trigger to catch.
  const hit = (t: number) => {
    const u = t % 1.6;
    const env = u < 0.005 ? u / 0.005 : Math.exp(-(u - 0.005) / 0.35);
    const f = 220 * (t % 6.4 < 3.2 ? 1 : 1.5);
    return env * 0.35 * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t) + 0.2 * Math.sin(6 * Math.PI * f * t)) + 0.004 * Math.sin(2 * Math.PI * 7919 * t * t);
  };
  // Written once as a 6.4 s loop and read as an analyser is, by copying, so a view's cost a frame is its own.
  const LOOP = Math.round(6.4 * RATE);
  const loop = [0, 1].map((ch) => Float32Array.from({ length: LOOP }, (_, i) => hit(i / RATE + ch * 0.003)));
  const started = performance.now();
  const demoTap: Tap = {
    sampleRate: RATE,
    channels: 2,
    read(out, channel = 0) {
      const data = loop[channel] ?? loop[0]!;
      const end = Math.round(((performance.now() - started) / 1000) * RATE);
      for (let i = 0, k = (((end - out.length) % LOOP) + LOOP) % LOOP; i < out.length; i++, k = k + 1 === LOOP ? 0 : k + 1) out[i] = data[k]!;
    },
  };

  // A 20 s take, written once.
  const length = 20 * RATE;
  const left = new Float32Array(length);
  const tone = harmonic(110, [0.4, 0.2, 0.1, 0.05], length, RATE);
  const hiss = noise(length, 9, 0.01);
  const mix = sum([tone, hiss]);
  for (let i = 0; i < length; i++) left[i] = mix[i]! * Math.exp(-((i / RATE) % 2.5) * 1.4) * (i / RATE > 17 ? 0 : 1);
  const short = { channels: [left], sampleRate: RATE };
  // A 300 s take for the spectrograph's bound (yggi/cell-ui#7): a slow sweep under the struck tones, made on request.
  let take = $state.raw(short);
  let spectrographMs = $state(0);
  function long() {
    const n = 300 * RATE;
    const x = new Float32Array(n);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      phase += (2 * Math.PI * 55 * 2 ** ((t / 300) * 8)) / RATE;
      x[i] = 0.2 * Math.sin(phase) + 0.6 * hit(t);
    }
    performance.mark('cell-ui:long-take-made');
    spectrographMs = 0;
    view = [0, 300];
    take = { channels: [x], sampleRate: RATE };
  }

  let mic = $state.raw<Mic>();
  let micError = $state('');
  const tap: Tap = $derived(mic?.tap ?? demoTap);
  // What the frame callback reads: a plain variable, never a $derived read inside a frame (decision 004).
  let current: Tap = demoTap;
  $effect(() => {
    current = tap;
  });

  let look = $state('amber');
  let tau = $state(120);
  let ms = $state(10);
  let gain = $state(6);
  let trigger = $state(-24);
  let release = $state(600);
  let armed = $state(false);
  let takeState = $state<TakeState>('waiting');
  let view = $state<[number, number]>([0, 20]);
  const duration = $derived(take.channels[0]!.length / RATE);
  let coords = $state<'cartesian' | 'polar'>('cartesian');
  let fold12 = $state(false);
  let pitch = $state(true);
  let mark = $state<'area' | 'line'>('area');
  let colour = $state<'pitch' | 'ramp'>('pitch');
  let playhead = $state<number | undefined>(undefined);
  let playing = $state(false);
  let cost = $state({ scope: 0, meter: 0, wave: 0, spectrum: 0, waterfall: 0, spectrograph: 0 });
  const costs = { scope: 0, meter: 0, wave: 0, spectrum: 0, waterfall: 0, spectrograph: 0 };
  const ema = (k: keyof typeof costs) => (v: number) => (costs[k] += (v - costs[k]) * 0.1);

  async function useMic() {
    try {
      mic = await micTap(undefined, 1);
      micError = '';
    } catch (e) {
      micError = e instanceof Error ? e.message : String(e);
    }
  }

  function stall() {
    const until = performance.now() + 200;
    while (performance.now() < until);
  }

  onMount(() => {
    const gate = new Gate();
    const frame = new Float32Array(1024);
    const stop = onFrames(
      (_t, dt) => {
        current.read(frame, 0);
        takeState = gate.step(dbOf(rms(frame) * amplitudeOf(gain)), trigger, release, armed, dt);
        if (playing) playhead = ((playhead ?? 0) + dt / 1000) % duration;
      },
      () => 33,
    );
    const show = setInterval(() => (cost = { ...costs }), 500);
    return () => (stop(), clearInterval(show), mic?.stop());
  });
</script>

<main>
  <header>
    <h1>cell-ui</h1>
    <p>The family's shared views, on test signals. Roadmap: <a href="https://github.com/yggi/cell-ui/issues/15">#15</a>.</p>
    <div class="row">
      <button onclick={useMic} disabled={!!mic}>{mic ? `Listening: ${mic.label || 'microphone'}` : 'Use the microphone'}</button>
      <button onclick={stall}>Block the main thread 200 ms</button>
      {#if micError}<span class="warn">{micError}</span>{/if}
    </div>
  </header>

  <section>
    <h2>Scope</h2>
    <div class="screen scope" data-shot="scope"><Scope {tap} {look} {tau} {ms} onframe={ema('scope')} /></div>
    <div class="row">
      <label>Look <select bind:value={look}><option>amber</option><option>flat</option><option>phosphor</option><option>ink</option></select></label>
      <label>Screen <input type="range" min="2" max="50" step="1" bind:value={ms} /> {ms} ms</label>
      <label>Afterglow τ <input type="range" min="0" max="1000" step="10" bind:value={tau} /> {tau} ms</label>
      <span class="cost">{cost.scope.toFixed(2)} ms a frame</span>
    </div>
  </section>

  <section>
    <h2>Level meter: gain, trigger, release</h2>
    <div class="row top">
      <div class="screen meter" data-shot="meter"><LevelMeter {tap} bind:gain bind:trigger {release} state={takeState} {armed} onframe={ema('meter')} /></div>
      <div class="controls">
        <label>Release <input type="range" min="0" max="5000" step="50" bind:value={release} /> {release} ms</label>
        <label><input type="checkbox" bind:checked={armed} /> Armed: record instead of preview</label>
        <p>Gain {gain > 0 ? '+' : ''}{gain} dB, trigger {trigger} dBFS: drag the handles, or focus one and use the arrows.</p>
        <span class="cost">{cost.meter.toFixed(2)} ms a frame</span>
      </div>
    </div>
  </section>

  <section>
    <h2>Spectrum</h2>
    <div class="row top">
      <div class="screen spectrum" class:wheel={coords === 'polar'} data-shot="spectrum">
        <Spectrum {tap} {coords} {fold12} {mark} pitch={pitch && !fold12} {look} onframe={ema('spectrum')} />
      </div>
    </div>
    <div class="row">
      <label>Coordinates <select bind:value={coords}><option value="cartesian">cartesian</option><option value="polar">polar: a wheel</option></select></label>
      <label>Mark <select bind:value={mark}><option>area</option><option>line</option></select></label>
      <label><input type="checkbox" bind:checked={fold12} /> Fold every octave onto one</label>
      <label><input type="checkbox" bind:checked={pitch} /> Pitch needle</label>
      <span class="cost">{cost.spectrum.toFixed(2)} ms a frame</span>
    </div>
  </section>

  <section>
    <h2>Waterfall</h2>
    <div class="screen waterfall" data-shot="waterfall"><Waterfall {tap} {colour} onframe={ema('waterfall')} /></div>
    <div class="row">
      <label>Colour <select bind:value={colour}><option value="pitch">by pitch</option><option value="ramp">the look's ramp</option></select></label>
      <span class="cost">{cost.waterfall.toFixed(2)} ms a frame; spectrum and waterfall together {(cost.spectrum + cost.waterfall).toFixed(2)} ms</span>
    </div>
  </section>

  <section>
    <h2>Waveform and spectrograph, one view</h2>
    <div class="screen wave" data-shot="waveform"><Waveform {take} {playhead} bind:view onframe={ema('wave')} /></div>
    <div class="screen graph" data-shot="spectrograph">
      <Spectrograph {take} {playhead} bind:view {colour} onframe={ema('spectrograph')} onready={(ms) => (spectrographMs = ms)} />
    </div>
    <div class="row">
      <button onclick={() => (playing = !playing)}>{playing ? 'Stop' : 'Play'}</button>
      <button onclick={() => (view = [0, duration])}>Whole take</button>
      <button onclick={long} disabled={duration >= 300}>A 300 s take</button>
      <span>{view[0].toFixed(3)} – {view[1].toFixed(3)} s: wheel to zoom, drag to pan</span>
      <span class="cost" data-ready={spectrographMs ? Math.round(spectrographMs) : undefined}>
        {cost.wave.toFixed(2)} ms a waveform draw, {cost.spectrograph.toFixed(2)} ms a spectrograph draw{spectrographMs ? `; ready in ${Math.round(spectrographMs)} ms` : ''}
      </span>
    </div>
  </section>
</main>

<style>
  :global(body) {
    margin: 0;
    background: #0a0b0d;
    color: #e6e2d6;
    font:
      14px/1.5 system-ui,
      sans-serif;
  }
  main {
    padding: 24px;
    max-width: 1100px;
    margin: 0 auto;
  }
  h1 {
    margin: 0;
  }
  h2 {
    font-size: 15px;
    margin: 24px 0 8px;
  }
  a {
    color: #ffb224;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    align-items: center;
    margin-top: 8px;
  }
  .top {
    align-items: flex-start;
  }
  .screen {
    border: 1px solid #222830;
    border-radius: 6px;
    padding: 6px;
    background: #111418;
  }
  .scope {
    height: 260px;
  }
  .meter {
    width: 140px;
    height: 300px;
    padding-bottom: 28px;
  }
  .wave {
    height: 180px;
  }
  .graph {
    height: 240px;
    margin-top: 8px;
  }
  .spectrum {
    height: 240px;
    flex: 1;
  }
  .spectrum.wheel {
    height: 420px;
    max-width: 420px;
  }
  .waterfall {
    height: 260px;
  }
  .controls {
    display: grid;
    gap: 10px;
    max-width: 420px;
  }
  .cost {
    color: #8a857a;
    font-variant-numeric: tabular-nums;
  }
  .warn {
    color: #ffb224;
  }
  button,
  select {
    background: #1a1e24;
    color: inherit;
    border: 1px solid #333b44;
    border-radius: 4px;
    padding: 6px 10px;
  }
</style>
