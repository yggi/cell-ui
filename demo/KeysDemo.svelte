<script lang="ts">
  // The keys and the roll (yggi/cell-ui#10, #11): a keyboard that plays a sine, lit from here and from "elsewhere"; a
  // roll of a phrase, and one of 10,000 notes for the bound of #11, its draws timed.
  import { onDestroy } from 'svelte';
  import type { NoteEvent } from '../src/dsp/notes';
  import { groupHex } from '../src/dsp/pitch-colour';
  import { LOOK_SAMPLES } from '../src/dsp/tuning';
  import type { Tap } from '../src/web/tap';
  import { Keys, Pads, Roll, Tuner, noteName, type Pad, type RollPick, type Struck } from '../src/widgets';

  let audio: AudioContext | undefined;
  const voices = new Map<number, { osc: OscillatorNode; gain: GainNode }>();
  const play = (e: Struck) => (e.on ? press(e.note, e.velocity) : release(e.note));
  function press(note: number, velocity: number) {
    last = `${noteName(note)} v${velocity}`;
    audio ??= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime((0.2 * velocity) / 127, audio.currentTime + 0.01);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    voices.get(note)?.osc.stop();
    voices.set(note, { osc, gain });
    pressed = [...pressed, note];
  }
  function release(note: number) {
    const v = voices.get(note);
    if (v && audio) {
      v.gain.gain.setTargetAtTime(0, audio.currentTime, 0.05);
      v.osc.stop(audio.currentTime + 0.3);
    }
    voices.delete(note);
    pressed = pressed.filter((n) => n !== note);
  }
  onDestroy(() => void audio?.close());

  let last = $state('none');
  let pressed = $state<number[]>([]);
  let along = $state(true);
  // "elsewhere": a C major chord arpeggiated, as MIDI in would light it
  let elsewhere = $state(false);
  let step = $state(0);
  const timer = setInterval(() => elsewhere && (step = (step + 1) % 3), 400);
  onDestroy(() => clearInterval(timer));
  const sounding = $derived(new Set(elsewhere ? [[60, 64, 67][step]!] : []));
  // "a score": the next two notes of a phrase, to read
  let reading = $state(false);
  const tune = [60, 62, 64, 65, 67, 69, 71, 72];
  const shown = $derived(new Set(reading ? [tune[step % tune.length]!, tune[(step + 1) % tune.length]!] : []));
  let shift = $state(0);
  // sixteen pads, a drum voice's
  const pads: Pad[] = Array.from({ length: 16 }, (_, i) => ({ note: 36 + i, label: `Drum ${i + 1}`, ...(i < 4 ? { name: ['Kick', 'Snare', 'Closed hat', 'Open hat'][i]! } : {}) }));
  let padLast = $state('none');
  const scale = new Set([48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72]);

  // a phrase, and its roll
  const phrase: NoteEvent[] = [60, 62, 64, 65, 67, 65, 64, 62, 60, 55, 48].map((p, i) => ({
    start: i * 0.5,
    end: i * 0.5 + (i === 10 ? 2 : 0.45),
    pitch: p,
    velocity: 0.4 + 0.06 * i,
  }));
  // the phrase as three parts, a melody over a bass and a held chord, coloured by part (decision 008)
  const parts: NoteEvent[] = [
    ...phrase.slice(0, 9).map((n) => ({ ...n, group: 0 })),
    ...[48, 43, 45, 41].map((p, i) => ({ start: i, end: i + 0.9, pitch: p, group: 1 })),
    ...[64, 67, 72].map((p) => ({ start: 0, end: 4, pitch: p - 12, velocity: 0.5, group: 2 })),
  ];
  let picked = $state('nothing yet');
  const pick = (p: RollPick) =>
    (picked = p.note ? `${noteName(p.note.pitch)} at ${p.note.start.toFixed(2)} s (note ${p.index})` : `${noteName(p.pitch)} at ${p.time.toFixed(2)} s, no note`);
  let playhead = $state(0);
  const moving = setInterval(() => (playhead = (playhead + 0.05) % 7), 50);
  onDestroy(() => clearInterval(moving));

  // 10,000 notes over ten minutes, for the bound
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const many: NoteEvent[] = Array.from({ length: 10000 }, (_, i) => {
    const start = i * 0.06 + r() * 0.05;
    return { start, end: start + 0.05 + r() * 0.5, pitch: 30 + Math.floor(r() * 60), velocity: r() };
  });
  let manyView = $state<[number, number]>([0, 60]);
  // counted in plain variables (a Plot calls this from its effect), shown each 100 ms
  let count = 0;
  let avg = 0;
  const drew = (ms: number) => ((count += 1), (avg = avg ? avg * 0.9 + ms * 0.1 : ms));
  let draws = $state(0);
  let drawMs = $state(0);
  const counted = setInterval(() => ((draws = count), (drawMs = avg)), 100);
  onDestroy(() => clearInterval(counted));

  // The tuner on a sine computed in the page: a note and how far off it is, set below, a little noise under it.
  let tuneNote = $state(45);
  let tuneCents = $state(-12);
  let tuneOn = $state(true);
  const tuneHz = $derived(440 * 2 ** ((tuneNote - 69 + tuneCents / 100) / 12));
  // The state read once a look, not once a sample: a signal read per sample costs the page more than the look does.
  const tuneTap: Tap = {
    sampleRate: 48000,
    channels: 1,
    read(out) {
      const hz = tuneOn ? tuneHz : 0;
      const end = Math.floor((performance.now() / 1000) * 48000);
      const w = (2 * Math.PI * hz) / 48000;
      for (let i = 0; i < out.length; i++) out[i] = hz ? 0.5 * Math.sin(w * (end - out.length + i)) + 0.01 * (Math.random() - 0.5) : 0;
    },
  };
  let looks = 0;
  let lookSum = 0;
  let lookMax = 0;
  const onlook = (ms: number) => ((looks++, (lookSum += ms)), (lookMax = Math.max(lookMax, ms)));
  let lookMs = $state('0');
  const lookShown = setInterval(() => (lookMs = `${looks} ${(looks ? lookSum / looks : 0).toFixed(3)} ${lookMax.toFixed(3)}`), 200);
  onDestroy(() => clearInterval(lookShown));
  let tuning = $state<import('../src/dsp/tuning').Tuning | null>(null);
</script>

<section>
  <h2>Keys</h2>
  <div class="keys" data-shot="keys">
    <Keys low={48} high={72} bind:shift switcher {shown} {sounding} marked={scale} velocity={along ? 'along' : 100} onnote={play} height="132px" label="Keyboard, C3 to C5" />
  </div>
  <div class="row">
    <label><input type="checkbox" bind:checked={along} /> Velocity from where a key is struck</label>
    <label><input type="checkbox" bind:checked={elsewhere} /> Sounding from elsewhere (as MIDI in)</label>
    <label><input type="checkbox" bind:checked={reading} /> Shown to read (a score's next notes)</label>
    <span data-last={last} data-pressed={pressed.join(' ')}>Last: {last}</span>
  </div>
  <p>
    A finger each holds its key, so chords play on a phone, and a finger sliding plays each key it crosses; a key held here is ringed. Narrower than its keys need, the span shrinks
    to whole octaves; the switcher moves it. Tab to the keys, the arrows move along them, Enter or Space plays.
  </p>
</section>

<section>
  <h2>Pads</h2>
  <div class="pads" data-shot="pads">
    <Pads {pads} label="Drums" {sounding} onnote={(e) => (e.on && (padLast = `${e.note} v${e.velocity}`), play(e))} />
  </div>
  <p><span data-pad-last={padLast}>Last: {padLast}</span>. The keys' surface as a grid: a finger each, sliding across strikes each pad, struck lower is louder.</p>
</section>

<section>
  <h2>Piano roll</h2>
  <div class="roll" data-shot="roll"><Roll notes={phrase} {playhead} onpick={pick} onnote={play} duration={7} /></div>
  <div class="row"><span data-picked={picked}>Picked: {picked}</span></div>
  <div class="roll" data-shot="roll-parts"><Roll notes={parts} colour="group" keys={false} label="Three parts, coloured by part" /></div>
  <div class="row">
    {#each ['melody', 'bass', 'chord'] as name, g (name)}<span><span class="swatch" style:background={groupHex(g)}></span> {name}</span>{/each}
  </div>
  <div class="roll tall" data-shot="roll-10000"><Roll notes={many} bind:view={manyView} keys={false} onframe={drew} label="10,000 notes" /></div>
  <div class="row">
    <span class="cost" data-draws={draws} data-ms={drawMs.toFixed(2)}>
      10,000 notes: {drawMs.toFixed(2)} ms a draw, {draws} draws; the wheel zooms, a drag pans, Shift and the wheel move the rows
    </span>
  </div>
</section>

<section>
  <h2>Tuner</h2>
  <div class="tuner" data-shot="tuner"><Tuner tap={tuneTap} bind:tuning {onlook} /></div>
  <div class="row">
    <label>Note <input type="range" min="21" max="108" bind:value={tuneNote} /> {noteName(tuneNote)}</label>
    <label>Off by <input type="range" min="-49" max="49" bind:value={tuneCents} /> {tuneCents} cents</label>
    <label><input type="checkbox" bind:checked={tuneOn} /> Sounding</label>
  </div>
  <div class="row">
    <span class="cost" data-tuning={tuning ? `${tuning.midi} ${tuning.cents.toFixed(2)}` : ''} data-looks={lookMs}>
      A look every 50 ms in the analysis worker; the page reads and posts {LOOK_SAMPLES} samples a look (here, computing them)
    </span>
  </div>
</section>

<style>
  .swatch {
    display: inline-block;
    width: 0.8em;
    height: 0.8em;
    border-radius: 2px;
    vertical-align: middle;
  }
  .tuner {
    height: 120px;
    max-width: 480px;
  }
  .row {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    align-items: center;
    margin: 0.5rem 0;
  }
  .keys {
    max-width: 720px;
  }
  .roll {
    height: 260px;
  }
  .roll.tall {
    height: 360px;
    margin-top: 1rem;
  }
</style>
