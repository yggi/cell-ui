<script lang="ts">
  // Every widget on the test signals of dsp/signals.ts, or the microphone on request: the page contact sheets and
  // the bounds of yggi/cell-ui#6 are measured on.
  import { onMount } from 'svelte';
  import { amplitudeOf, dbOf, rms } from '../src/dsp/level';
  import { harmonic, noise, sum, sweep } from '../src/dsp/signals';
  import { onFrames } from '../src/web/frames';
  import { micTap, type Mic, type Tap } from '../src/web/tap';
  import { forkAbove, qOf } from '../src/dsp/forks';
  import { Harmonograph, LevelMeter, Lissajous, Markers, Plot, Ramps, Region, Scalogram, Scope, Spectrograph, Spectrum, Waterfall, Waveform } from '../src/widgets';
  import { bandCentres, logBandsInto, type DbSpectrum } from '../src/dsp/bands';
  import { Spectra } from '../src/dsp/fft';
  import { Supplier, type TraceReading } from '../src/web/supply';
  import type { PlotSpec } from '../src/dsp/plot';
  import type { Geometry } from '../src/web/render';
  import type { Clip, TakeState } from '../src/widgets/types';
  import { Gate } from './gate';
  import KeysDemo from './KeysDemo.svelte';
  import UiDemo from './UiDemo.svelte';
  import MarksDemo from './MarksDemo.svelte';
  import AppDemo from './AppDemo.svelte';
  import FacesDemo from './FacesDemo.svelte';
  import LiveDemo from './LiveDemo.svelte';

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
  let clip = $state<Clip>(null);
  let view = $state<[number, number]>([0, 20]);
  const duration = $derived(take.channels[0]!.length / RATE);
  let coords = $state<'cartesian' | 'polar'>('cartesian');
  let fold12 = $state(false);
  let pitch = $state(true);
  let mark = $state<'area' | 'line'>('area');
  let colour = $state<'pitch' | 'ramp'>('pitch');
  let playhead = $state<number | undefined>(undefined);
  let playing = $state(false);
  let cost = $state({ scope: 0, meter: 0, wave: 0, spectrum: 0, waterfall: 0, spectrograph: 0, bands: 0, bins: 0, rows: 0, trace: 0 });
  const costs = { scope: 0, meter: 0, wave: 0, spectrum: 0, waterfall: 0, spectrograph: 0, bands: 0, bins: 0, rows: 0, trace: 0 };

  // An app's own readings (yggi/cell-ui#55), read here as the apps read them: Jambot's tuner's bands (27.5 to
  // 4186.01 Hz, 24 an octave: 175 bands) every 50 ms, Cell studio's player's bins (8192 of them, an analyser node's)
  // every frame, and a cell's value over the last 2 s, a step each eighth at 120 bpm.
  const TUNER = { lowHz: 27.5, highHz: 4186.01, perOctave: 24 };
  const bandSupply = new Supplier<DbSpectrum>();
  const binSupply = new Supplier<DbSpectrum>();
  const traceSupply = new Supplier<TraceReading>();
  const traceSpec: PlotSpec = {
    frame: { x: { dim: 'time', unit: 's', range: [-2, 0] }, y: { dim: 'level', unit: 'FS', range: [0, 1] }, projection: 'cartesian' },
    layers: [{ source: 'value', reading: 'trace', mark: 'line', options: { steps: true } }],
    look: 'amber',
  };
  const ema = (k: keyof typeof costs) => (v: number) => (costs[k] += (v - costs[k]) * 0.1);

  // The edit layers (yggi/cell-ui#25) over the 20 s take, on their own view: a region, its ramps and markers, the
  // values the demo's to keep, as an app's. `draws` counts the views' canvas draws, so a drag shows it costs none.
  let editView = $state<[number, number]>([0, 20]);
  let region = $state<[number, number]>([2.5, 12]);
  // A take as short as cell-universe's 1.79 s one, a region resting at both edges: its labels clear of the handles (#30, #31).
  let spanned = $state<[number, number]>([0, 1.79]);
  let shortView = $state<[number, number]>([0, 1.79]);
  let rampIn = $state(0.4);
  let rampOut = $state(1.5);
  let markers = $state<number[]>([5, 7.5]);
  let placing = $state(false);
  let draws = $state({ wave: 0, graph: 0 });
  const drawn = { wave: 0, graph: 0 };
  let editReady = $state(false);
  // The scalogram's take (yggi/cell-ui#9): its bound's, 30 s at 48 kHz, a sweep from 20 Hz to 20 kHz over the struck
  // tones, made on request, each grid's time to ready shown and read by tools/scalogram/bench.mjs.
  let chirp = $state.raw<{ channels: Float32Array[]; sampleRate: number }>();
  let chirpView = $state<[number, number]>([0, 30]);
  let ready = $state({ cwt: 0, stft: 0 });
  function makeChirp() {
    const s = sweep(20, 20000, 30 * RATE, RATE, 0.3);
    ready = { cwt: 0, stft: 0 };
    chirp = { channels: [Float32Array.from(s, (v, i) => v + 0.5 * hit(i / RATE))], sampleRate: RATE };
  }
  const seconds = (v: number) => `${v.toFixed(3)} s`;

  // The figures (yggi/cell-ui#8): two notes struck every 2 s, tempered as a keyboard plays them, written once a choice
  // as a 4 s loop, so the forks hear an interval and the Lissajous sees one note on each side.
  const FX = 261.63;
  let interval = $state<[number, number, number]>([3, 2, 7]);
  let cents = $state(0);
  let resonance = $state(52);
  let figureGain = $state(1);
  let levelled = $state(false);
  let figureTau = $state(700);
  let figureLook = $state('amber');
  let bloom = $state<'auto' | 'stroke' | 'css' | 'none'>('auto');
  let mode = $state<'forks' | 'xy'>('forks');
  let silent = $state(false);
  const FIG_LOOP = 4 * RATE;
  function loopTap(channels: Float32Array[]): Tap {
    const t0 = performance.now();
    return {
      sampleRate: RATE,
      channels: channels.length,
      read(out, channel = 0) {
        const data = channels[channel] ?? channels[0]!;
        const end = Math.round(((performance.now() - t0) / 1000) * RATE);
        for (let i = 0, k = (((end - out.length) % FIG_LOOP) + FIG_LOOP) % FIG_LOOP; i < out.length; i++, k = k + 1 === FIG_LOOP ? 0 : k + 1) out[i] = data[k]!;
      },
    };
  }
  const figureTaps = $derived.by(() => {
    const fy = FX * 2 ** (interval[2] / 12);
    const a = new Float32Array(FIG_LOOP);
    const b = new Float32Array(FIG_LOOP);
    const sum = new Float32Array(FIG_LOOP);
    if (!silent)
      for (let i = 0; i < FIG_LOOP; i++) {
        const t = i / RATE;
        const env = Math.exp(-(t % 2) / 1.2) * Math.min(1, (t % 2) / 0.01);
        a[i] = 0.4 * env * Math.sin(2 * Math.PI * FX * t);
        b[i] = 0.4 * env * Math.sin(2 * Math.PI * fy * t);
        sum[i] = 0.5 * (a[i]! + b[i]!);
      }
    return { forks: loopTap([sum]), pair: loopTap([a, b]) };
  });
  let figureCost = $state({ harmonograph: 0, lissajous: 0 });
  const figureCosts = { harmonograph: 0, lissajous: 0 };
  // Each frame's time is also kept for the bench (tools/figures/bench.mjs) while it asks: `window.cellUiFrames`.
  const emaFigure = (k: keyof typeof figureCosts) => (v: number) => {
    figureCosts[k] += (v - figureCosts[k]) * 0.1;
    (window as { cellUiFrames?: Record<string, number[]> }).cellUiFrames?.[k]?.push(v);
  };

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
    const centres = bandCentres(TUNER);
    const tunerSpectra = new Spectra(8192);
    const tunerBuf = new Float32Array(8192);
    const looks = setInterval(() => {
      current.read(tunerBuf, 0);
      bandSupply.push({ db: logBandsInto(tunerSpectra.read(tunerBuf, RATE), centres, 24, new Float64Array(centres.length)), lowHz: 27.5, perOctave: 24 });
    }, 50);
    const playerSpectra = new Spectra(16384);
    const playerBuf = new Float32Array(16384);
    const bins = new Float32Array(8192);
    const ts = Float64Array.from({ length: 33 }, (_, i) => -2 + i / 16);
    const stopSupplies = onFrames(
      (t) => {
        current.read(playerBuf, 0);
        const { magnitudes, binHz } = playerSpectra.read(playerBuf, RATE);
        for (let k = 0; k < bins.length; k++) bins[k] = 20 * Math.log10(Math.max(magnitudes[k] ?? 0, 1e-7));
        binSupply.push({ db: bins, binHz });
        const now = t / 1000;
        const v = Float64Array.from(ts, (dt) => {
          const step = Math.floor((now + dt) * 4);
          return step % 8 === 7 ? NaN : ((step * 5) % 8) / 8 + 0.06;
        });
        traceSupply.push({ t: ts.map((dt) => dt - (((now % 0.25) + 0.25) % 0.25)), v });
      },
      () => 16,
    );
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
    const show = setInterval(() => ((cost = { ...costs }), (draws = { ...drawn }), (figureCost = { ...figureCosts })), 100);
    return () => (stop(), stopSupplies(), clearInterval(looks), clearInterval(show), mic?.stop());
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
      <div class="screen meter" data-shot="meter"><LevelMeter {tap} bind:gain bind:trigger bind:clip {release} state={takeState} {armed} onframe={ema('meter')} /></div>
      <div class="controls">
        <label>Release <input type="range" min="0" max="5000" step="50" bind:value={release} /> {release} ms</label>
        <label><input type="checkbox" bind:checked={armed} /> Armed: record instead of preview</label>
        <p>Gain {gain > 0 ? '+' : ''}{gain} dB, trigger {trigger} dBFS: drag the handles, or focus one and use the arrows.</p>
        <p>Clip: {clip ?? 'none'} (raise the gain past full scale for the gain's; press the lamp to clear it).</p>
        <span class="cost">{cost.meter.toFixed(2)} ms a frame</span>
      </div>
    </div>
    <p>In a narrow column: 90 px, its caption on 2 lines at most, and 200 px, on 1 (#32).</p>
    <div class="row top">
      <div class="screen meter narrow" data-shot="meter-90"><LevelMeter {tap} {gain} {trigger} {release} state={takeState} {armed} /></div>
      <div class="screen meter" style:width="200px" data-shot="meter-200"><LevelMeter {tap} {gain} {trigger} {release} state={takeState} {armed} /></div>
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
    <h2>An app's own readings</h2>
    <p class="cost">What an app has read itself, drawn as it comes (#55): a tuner's 175 bands every 50 ms, a player's 8192 bins every frame, a value over 2 s.</p>
    <div class="screen spectrum" data-shot="supplied-bands">
      <Spectrum supply={bandSupply} lowHz={27.5} highHz={4186.01} hold={false} label="A tuner's own bands" onframe={ema('bands')} />
    </div>
    <div class="screen waterfall" data-shot="supplied-rows">
      <Waterfall supply={bandSupply} lowHz={27.5} highHz={4186.01} seconds={5} rowMs={50} label="A tuner's own bands, a row each" onframe={ema('rows')} />
    </div>
    <div class="screen spectrum" data-shot="supplied-bins"><Spectrum supply={binSupply} label="A player's own bins" onframe={ema('bins')} /></div>
    <div class="screen wave" data-shot="trace"><Plot spec={traceSpec} sources={{ value: traceSupply }} label="A value over the last 2 s" onframe={ema('trace')} /></div>
    <div class="row">
      <span class="cost" data-cost="supplied">
        {cost.bands.toFixed(2)} ms a frame for the bands, {cost.rows.toFixed(2)} for their rows, {cost.bins.toFixed(2)} for the bins, {cost.trace.toFixed(2)} for the trace
      </span>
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

  <section>
    <h2>Scalogram: the wavelets' view</h2>
    <p>A Morlet wavelet transform on the spectrogram's bands: sharp in time low down, where the spectrogram's window smears, and wider in pitch high up.</p>
    {#if chirp}
      <div class="screen wave"><Waveform take={chirp} bind:view={chirpView} label="The sweep" /></div>
      <div class="screen graph" data-shot="scalogram">
        <Scalogram take={chirp} bind:view={chirpView} {colour} label="The sweep, its scalogram" onready={(ms) => (ready.cwt = ms)} />
      </div>
      <!-- the spectrogram once the scalogram is ready, so the worker times each alone -->
      <div class="screen graph" data-shot="scalogram-stft">
        {#if ready.cwt}<Spectrograph take={chirp} bind:view={chirpView} {colour} label="The sweep, its spectrogram" onready={(ms) => (ready.stft = ms)} />{/if}
      </div>
    {/if}
    <div class="row">
      <button onclick={makeChirp}>A 30 s sweep</button>
      <span class="cost" data-cwt={ready.cwt ? Math.round(ready.cwt) : undefined} data-stft={ready.stft ? Math.round(ready.stft) : undefined}>
        {ready.cwt ? `scalogram ready in ${Math.round(ready.cwt)} ms` : ''}{ready.stft ? `, spectrogram in ${Math.round(ready.stft)} ms` : ''}
      </span>
    </div>
  </section>

  <section>
    <h2>Harmonograph and Lissajous</h2>
    <div class="row top">
      <div class="screen figure" data-shot="harmonograph" data-cost={figureCost.harmonograph.toFixed(3)}>
        <Harmonograph
          tap={mic?.tap ?? figureTaps.forks}
          fx={FX}
          ratio={[interval[0], interval[1]]}
          {cents}
          q={qOf(resonance)}
          gain={figureGain}
          level={levelled}
          tau={figureTau}
          {mode}
          look={figureLook}
          {bloom}
          onframe={emaFigure('harmonograph')}
        />
      </div>
      <div class="screen figure" data-shot="lissajous">
        <Lissajous tap={figureTaps.pair} tau={figureTau} look={figureLook} {bloom} onframe={emaFigure('lissajous')} />
      </div>
    </div>
    <div class="row">
      <label>
        Interval <select bind:value={interval}>
          <option value={[2, 1, 12]}>octave 2:1</option><option value={[3, 2, 7]}>fifth 3:2</option><option value={[5, 4, 4]}>major third 5:4</option><option value={[9, 8, 2]}>
            whole step 9:8
          </option>
        </select>
      </label>
      <label>Y fork off just <input type="range" min="-30" max="30" step="0.5" bind:value={cents} /> {cents} cents</label>
      <label>Resonance <input type="range" min="0" max="100" bind:value={resonance} /> Q {Math.round(qOf(resonance))}</label>
      <label>Size <input type="range" min="0.2" max="4" step="0.1" bind:value={figureGain} /> ×{figureGain}</label>
      <label><input type="checkbox" bind:checked={levelled} /> Level</label>
      <label><input type="checkbox" bind:checked={silent} /> Silence: the ember alone</label>
    </div>
    <div class="row">
      <label>Look <select bind:value={figureLook}><option>amber</option><option>phosphor</option><option>p7</option><option>flat</option><option>ink</option></select></label>
      <label>Bloom <select bind:value={bloom}><option>auto</option><option>stroke</option><option>css</option><option>none</option></select></label>
      <label>Afterglow τ <input type="range" min="50" max="3000" step="50" bind:value={figureTau} /> {figureTau} ms</label>
      <label>Mode <select bind:value={mode}><option value="forks">forks</option><option value="xy">xy: the tap's left and right</option></select></label>
      <span class="cost">{figureCost.harmonograph.toFixed(2)} ms a harmonograph frame, {figureCost.lissajous.toFixed(2)} ms a Lissajous frame</span>
    </div>
    <p>
      The forks hear the chord: tuned to its two notes ({FX} Hz and {forkAbove(FX, [interval[0], interval[1]], cents).toFixed(2)} Hz), they draw its ratio, and the tempered interval
      turns it.
    </p>
  </section>

  {#snippet edit(g: Geometry)}
    <Ramps {g} from={region[0]} to={region[1]} {rampIn} {rampOut} />
    <Region {g} from={region[0]} to={region[1]} bounds={[0, duration]} format={seconds} onchange={(a, b) => (region = [a, b])} />
    <Markers {g} at={markers} bounds={region} {placing} label="Cut" format={seconds} onchange={(at) => (markers = at)} />
  {/snippet}
  {#snippet whole(g: Geometry)}
    <Region {g} from={spanned[0]} to={spanned[1]} bounds={[0, 1.79]} format={seconds} onchange={(a, b) => (spanned = [a, b])} />
  {/snippet}
  {#snippet shown(g: Geometry)}
    <Ramps {g} from={region[0]} to={region[1]} {rampIn} {rampOut} />
    <Region {g} from={region[0]} to={region[1]} passive />
    <Markers {g} at={markers} passive />
  {/snippet}

  <section>
    <h2>Labels: clear of a handle at the edge, one a 64 px across</h2>
    <p>A 1.79 s take, its region from edge to edge, at a phone's 324 px and across the page (#30, #31).</p>
    <div class="row top">
      <div class="screen phone" data-shot="labels-324">
        <Waveform {take} bind:view={shortView} label="A short take" overlay={whole} />
        <Spectrograph {take} bind:view={shortView} {colour} label="A short take, its spectrograph" overlay={whole} />
        <Spectrum {tap} label="A spectrum at a phone's width" />
      </div>
    </div>
    <div class="screen wave" data-shot="labels-wide"><Waveform {take} bind:view={shortView} label="A short take, wide" overlay={whole} /></div>
  </section>

  <section>
    <h2>Edit layers: a region, its ramps, markers</h2>
    <div class="screen wave" data-shot="edit"><Waveform {take} bind:view={editView} label="Editing" overlay={edit} onframe={() => drawn.wave++} /></div>
    <div class="screen graph">
      <Spectrograph {take} bind:view={editView} {colour} label="Editing, its spectrograph" overlay={shown} onframe={() => drawn.graph++} onready={() => (editReady = true)} />
    </div>
    <div class="row">
      <label><input type="checkbox" bind:checked={placing} /> Place markers: a tap adds one</label>
      <label>Ramp in <input type="range" min="0" max="3" step="0.05" bind:value={rampIn} /> {rampIn} s</label>
      <label>Ramp out <input type="range" min="0" max="3" step="0.05" bind:value={rampOut} /> {rampOut} s</label>
      <span data-region={region.map((v) => v.toFixed(4)).join(' ')} data-markers={markers.map((v) => v.toFixed(4)).join(' ')}>
        {seconds(region[0])} – {seconds(region[1])}, markers {markers.map(seconds).join(', ') || 'none'}
      </span>
      <span class="cost" data-draws="{draws.wave} {draws.graph}" data-ready={editReady || undefined}>{draws.wave} waveform and {draws.graph} spectrograph draws</span>
    </div>
    <p>Drag an edge or a marker, or focus one: the arrows move it 1 % of the view, Shift 10 %, Home and End to its bounds, Delete removes a marker.</p>
  </section>

  <KeysDemo />
  <UiDemo />
  <MarksDemo />
  <AppDemo />
  <FacesDemo />
  <LiveDemo />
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
  .meter.narrow {
    width: 90px;
  }
  .phone {
    display: grid;
    grid-template-rows: 120px 120px 120px;
    gap: 8px;
    width: 324px;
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
  .figure {
    width: 400px;
    height: 400px;
    max-width: 100%;
    padding: 0;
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
