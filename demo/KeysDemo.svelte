<script lang="ts">
  // The keys and the roll (yggi/cell-ui#10, #11): a keyboard that plays a sine, lit from here and from "elsewhere"; a
  // roll of a phrase, and one of 10,000 notes for the bound of #11, its draws timed.
  import { onDestroy } from 'svelte';
  import type { NoteEvent } from '../src/dsp/notes';
  import { groupHex } from '../src/dsp/pitch-colour';
  import { LOOK_SAMPLES } from '../src/dsp/tuning';
  import type { Tap } from '../src/web/tap';
  import { Keys, Pads, Roll, StepGrid, Through, Tuner, playedBy, noteName, type Pad, type RollPick, type Struck } from '../src/widgets';
  import { chromaticRows, keyboardLayout, keysAcross, keysDown } from '../src/widgets/keys/place';
  import { EDGE, laneRows } from '../src/dsp/roll';
  import type { StepCell, StepEdit } from '../src/dsp/steps';
  import { Segmented } from '../src/ui';
  import type { RollMarks } from '../src/dsp/plot';

  // A band on one grid and a lead falling onto its keys (#56): 4 bars of 16 steps at 120 bpm, a step 0.125 s; the lead
  // a chevron, the chords pills, the bass blocks, the drums squares in a strip of three rows (1000 kick, 1001 snare,
  // 1002 hats); a player's notes outlined in their colour, a bar ringed where a motif came from.
  const STEP = 0.125;
  const band: NoteEvent[] = [];
  const lead = [72, 74, 76, 79, 76, 74, 72, 71];
  for (let bar = 0; bar < 4; bar++) {
    const t = bar * 16 * STEP;
    const root = [60, 57, 53, 55][bar]!;
    for (const p of [root, root + 4, root + 7]) band.push({ start: t, end: t + 15 * STEP, pitch: p, group: 1 });
    for (let b = 0; b < 4; b++) band.push({ start: t + b * 4 * STEP, end: t + (b * 4 + 3) * STEP, pitch: root - 24, group: 2 });
    lead.forEach((p, i) => band.push({ start: t + i * 2 * STEP, end: t + (i * 2 + 1.6) * STEP, pitch: p - (bar % 2) * 2, group: 0, ...(bar === 2 ? { outline: 0 } : {}) }));
    for (let k = 0; k < 16; k++) {
      if (k % 2 === 0) band.push({ start: t + k * STEP, end: t + (k + 0.8) * STEP, pitch: 1002, group: 3 });
      if (k % 8 === 0) band.push({ start: t + k * STEP, end: t + (k + 0.8) * STEP, pitch: 1000, group: 3 });
      if (k % 8 === 4) band.push({ start: t + k * STEP, end: t + (k + 0.8) * STEP, pitch: 1001, group: 3 });
    }
  }
  const bandRows = laneRows([
    { rows: Array.from({ length: 34 }, (_, i) => 81 - i).concat(Array.from({ length: 28 }, (_, i) => 47 - i)), share: 5 },
    { rows: [1002, 1001, 1000], share: 1 },
  ]);
  let now = $state(0);
  const clock = setInterval(() => (now = (now + STEP) % (64 * STEP)), STEP * 1000);
  onDestroy(() => clearInterval(clock));
  const bandMarks = $derived<RollMarks>({
    shapes: ['chevron', 'pill', 'block', 'square'],
    order: [1, 2, 3, 0],
    outlines: ['#ff4fa3'],
    now,
    past: 0.5,
    spans: [{ from: 4, to: 6, colour: '#ff4fa3' }],
    lines: [0, 2, 4, 6],
  });
  // Counted plainly and shown on a timer: state written inside the draw would draw again.
  let bandAvg = 0;
  let bandCount = 0;
  let bandMs = $state(0);
  let bandDraws = $state(0);
  const drewBand = (ms: number) => ((bandAvg += (ms - bandAvg) * 0.1), bandCount++);
  const bandShown = setInterval(() => ((bandMs = bandAvg), (bandDraws = bandCount)), 200);
  onDestroy(() => clearInterval(bandShown));
  // the lead alone, falling onto a keyboard's own places: every key, or the scale's alone, each wider
  const leadNotes = band.filter((n) => n.group === 0);
  const fullKeys = keysAcross(keyboardLayout(65, 84));
  // the scale's keys from C5 alone: the lead's notes under them (B♭4, A4) are thin marks at the left edge
  const scaleNotes = [72, 74, 76, 77, 79, 81, 82, 84];
  const scaleKeys = scaleNotes.map((note, i) => ({ note, black: false, at: (100 * i) / scaleNotes.length, size: 100 / scaleNotes.length }));
  const fallView = $derived<[number, number]>([now - 1, now + 2]);
  const fallMarks = $derived<RollMarks>({ shapes: ['chevron'], outlines: ['#ff4fa3'], now, past: 0.6, ahead: 0.4, lines: [0, 2, 4, 6], edges: EDGE });

  // Step grids (#57): a kit's bar, the band's hits as dots under one's own squares, and a lead's 2 bars on piano keys
  // with ghosts of the chords; each edit applied here as an app would, the last shown; and 64 × 48 for the bound.
  const KIT = [1000, 1001, 1002, 1003, 1004, 1005];
  const kitNames: Record<number, string> = { 1000: 'Kick', 1001: 'Snare', 1002: 'Hat', 1003: 'Open', 1004: 'Clap', 1005: 'Tom' };
  const bandHits: StepCell[] = [0, 4, 8, 12]
    .flatMap((s) => [{ row: 1000, step: s, group: 1 }, ...(s % 8 === 4 ? [{ row: 1001, step: s, group: 1 }] : [])])
    .concat(Array.from({ length: 8 }, (_, i) => ({ row: 1002, step: i * 2, group: 1 })));
  let kitOwn = $state<StepCell[]>([
    { row: 1000, step: 0, group: 0 },
    { row: 1004, step: 4, group: 0 },
    { row: 1004, step: 12, group: 0 },
    { row: 1005, step: 14, group: 0 },
  ]);
  // one's own teal squares, ringed amber where the band hits too; the band's amber dots over them (colours as CSS names them)
  const kitCells = $derived([...bandHits, ...kitOwn.map((c) => (bandHits.some((b) => b.row === c.row && b.step === c.step) ? { ...c, outline: 0 } : c))]);
  const kitMarks: RollMarks = {
    shapes: ['square', 'dot'],
    order: [0, 1],
    colours: ['var(--demo-teal, #2bb5a8)', 'var(--demo-amber, #e8a23a)'],
    outlines: ['var(--demo-amber, #e8a23a)'],
  };
  let leadCells = $state<StepCell[]>([
    { row: 72, step: 0, length: 2 },
    { row: 74, step: 2, length: 2 },
    { row: 76, step: 4, length: 4 },
    { row: 79, step: 8, length: 2 },
    { row: 77, step: 10, length: 6 },
  ]);
  const leadGhosts: StepCell[] = [0, 16].flatMap((s, i) => [60, 64, 67].map((r) => ({ row: r + i * 2, step: s, length: 16 })));
  const leadRows = Array.from({ length: 25 }, (_, i) => 84 - i);
  let lastEdit = $state('');
  let edits = $state(0);
  /** An app's side of an edit: the cell starting there replaced, or cleared. */
  function applyTo(cells: StepCell[], e: StepEdit, group?: number): StepCell[] {
    lastEdit = `${e.kind} ${e.row} ${e.step}${e.kind === 'set' ? ` ${e.length}` : ''}`;
    edits++;
    const rest = cells.filter((c) => !(c.row === e.row && c.step === e.step));
    return e.kind === 'set' ? [...rest, { row: e.row, step: e.step, length: e.length, ...(group !== undefined ? { group } : {}) }] : rest;
  }
  // the bound: 64 steps × 48 rows, a third of them on, redrawn on each edit
  const BIG_ROWS = Array.from({ length: 48 }, (_, i) => 83 - i);
  let bigCells = $state<StepCell[]>(BIG_ROWS.flatMap((row, r) => Array.from({ length: 64 }, (_, s) => ({ row, step: s })).filter((c) => (c.step + r) % 3 === 0)));
  let heardStep = $state(0);
  const stepClock = setInterval(() => (heardStep = (heardStep + 1) % 16), STEP * 1000);
  onDestroy(() => clearInterval(stepClock));
  // each redraw after the first (which sets the canvas up), timed; shown as the median and the most
  const gridTimes: number[] = [];
  let gridCount = 0;
  let gridMs = $state(0);
  let gridMax = $state(0);
  let gridDraws = $state(0);
  const drewGrid = (ms: number) => gridCount++ && gridTimes.push(ms);
  const gridShown = setInterval(() => {
    const sorted = [...gridTimes].sort((a, b) => a - b);
    gridMs = sorted[Math.floor(sorted.length / 2)] ?? 0;
    gridMax = sorted.at(-1) ?? 0;
    gridDraws = gridCount;
  }, 200);
  onDestroy(() => clearInterval(gridShown));

  // Notes through a surface (#63). A learner's piano: the lead falls in, and what was played falls out (a little early
  // or late, one key wrong, one missed), the lead carried through faint under it.
  const lead2 = keysAcross(keyboardLayout(65, 84));
  const asked = band.filter((n) => n.group === 0);
  const played: NoteEvent[] = asked
    .filter((_, i) => i % 11 !== 9)
    .map((n, i) => ({ ...n, start: n.start + (((i * 37) % 7) - 3) * 0.012, pitch: i % 13 === 5 ? n.pitch + 1 : n.pitch, outline: 0 }));
  const playedNow = $derived(playedBy(played, now));
  // A processor: the chords into an arpeggiator (up, over its octaves, at its rate), its arpeggios out on a wider keyboard;
  // its face the surface, its parameters on it.
  const chordKeys = keysAcross(keyboardLayout(48, 72));
  const arpKeys = keysAcross(keyboardLayout(48, 96));
  const chords = band.filter((n) => n.group === 1);
  let rate = $state<'8' | '16'>('16');
  let octaves = $state<'1' | '2' | '3'>('2');
  const arpeggios = $derived.by(() => {
    const out: NoteEvent[] = [];
    const each = rate === '8' ? 2 * STEP : STEP;
    const starts = [...new Set(chords.map((c) => c.start))];
    for (const t of starts) {
      const held = chords.filter((c) => c.start === t);
      const end = Math.max(...held.map((c) => c.end));
      const up = Array.from({ length: Number(octaves) }, (_, o) => held.map((c) => c.pitch + 12 * o).sort((a, b) => a - b)).flat();
      for (let k = 0; t + k * each < end; k++) out.push({ start: t + k * each, end: t + k * each + each * 0.8, pitch: up[k % up.length]!, group: 1 });
    }
    return out;
  });
  const arpNow = $derived(playedBy(arpeggios, now));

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
  <h2>A band's roll, and a lead falling onto its keys</h2>
  <div class="roll" data-shot="roll-band">
    <Roll notes={band} rows={bandRows} view={[0, 8]} marks={bandMarks} keys={false} onframe={drewBand} label="The band, four voices on one grid" />
  </div>
  <div class="row">
    <span class="cost" data-band-ms={bandMs.toFixed(2)}>{band.length} notes, redrawn each step: {bandMs.toFixed(2)} ms a draw, {bandDraws} draws</span>
    <div class="glyph" data-shot="roll-glyph"><Roll notes={band} rows={bandRows} view={[0, 8]} marks={bandMarks} keys={false} label="The band as a glyph" /></div>
  </div>
  <div class="falls">
    <div class="fall" data-shot="roll-falling">
      <Roll notes={leadNotes} direction="down" places={fullKeys} view={fallView} marks={fallMarks} label="The lead, falling onto every key" />
    </div>
    <div class="fall" data-shot="roll-falling-scale">
      <Roll notes={leadNotes} direction="down" places={scaleKeys} view={fallView} marks={fallMarks} label="The lead, falling onto the scale's keys alone" />
    </div>
  </div>
</section>

<section>
  <h2>Notes through a surface</h2>
  <div class="throughs">
    <div class="through" data-shot="through-learner">
      <Through incoming={asked} outgoing={playedNow} {now} carry places={lead2} inMarks={{ shapes: ['chevron'] }} outMarks={{ outlines: ['#ff4fa3'] }} label="A learner's piano" />
    </div>
    <div class="through" data-shot="through-arpeggiator">
      <Through
        incoming={chords}
        outgoing={arpNow}
        {now}
        places={chordKeys}
        outPlaces={arpKeys}
        inMarks={{ shapes: ['block', 'pill'] }}
        surfaceSize="88px"
        label="Chords through an arpeggiator"
      >
        {#snippet surface()}
          <div class="cell-ui face">
            <Keys keys={chordKeys} direction="across" shown={new Set(chords.filter((c) => c.start <= now && now < c.end).map((c) => c.pitch))} label="Chords in" />
            <div class="params">
              <Segmented
                small
                label="Rate"
                bind:value={rate}
                options={[
                  { value: '8', label: '1/8' },
                  { value: '16', label: '1/16' },
                ]}
              />
              <Segmented
                small
                label="Octaves"
                bind:value={octaves}
                options={[
                  { value: '1', label: '1' },
                  { value: '2', label: '2' },
                  { value: '3', label: '3' },
                ]}
              />
            </div>
          </div>
        {/snippet}
      </Through>
    </div>
  </div>
  <div class="through across" data-shot="through-across">
    <Through incoming={asked} outgoing={playedNow} {now} carry direction="across" places={keysDown(chromaticRows(65, 84))} label="The learner's piano, across" />
  </div>
</section>

<section>
  <h2>Step grids</h2>
  <div class="steps-kit" data-shot="steps-kit">
    <StepGrid
      rows={KIT}
      steps={16}
      groups={[4]}
      cells={kitCells}
      heard={heardStep}
      keys="labels"
      name={(r) => kitNames[r] ?? String(r)}
      marks={kitMarks}
      onedit={(e) => (kitOwn = applyTo(kitOwn, e, 0))}
      label="A kit's bar"
    />
  </div>
  <div class="steps-lead" data-shot="steps-lead">
    <StepGrid
      rows={leadRows}
      steps={32}
      groups={[4]}
      bar={16}
      rowLines={[72, 60]}
      end={28}
      share={0.6}
      commit="release"
      minStep={28}
      touch="pan-y"
      cells={leadCells}
      ghosts={leadGhosts}
      heard={heardStep}
      colour="pitch"
      onedit={(e) => (leadCells = applyTo(leadCells, e))}
      label="A lead's two bars"
    />
  </div>
  <div class="row">
    <span class="cost" data-edits={edits} data-last-edit={lastEdit}>{edits} edits, the last: {lastEdit || 'none'}</span>
  </div>
  <div class="steps-big" data-shot="steps-big">
    <StepGrid
      rows={BIG_ROWS}
      steps={64}
      groups={[4]}
      cells={bigCells}
      heard={heardStep}
      colour="pitch"
      keys="piano"
      onedit={(e) => (bigCells = applyTo(bigCells, e))}
      onframe={drewGrid}
      label="64 steps by 48 rows"
    />
  </div>
  <div class="row">
    <span class="cost" data-grid-ms={gridMs.toFixed(2)} data-grid-max={gridMax.toFixed(2)} data-grid-draws={gridDraws}>
      {bigCells.length} cells, 64 × 48, the step heard moving: an edit redrawn in {gridMs.toFixed(2)} ms (the most {gridMax.toFixed(2)}), {gridDraws} draws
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
  .glyph {
    width: 48px;
    height: 48px;
  }
  .falls {
    display: flex;
    gap: 1rem;
  }
  .fall {
    flex: 1;
    height: 360px;
  }
  .throughs {
    display: flex;
    gap: 1rem;
  }
  .through {
    flex: 1;
    height: 480px;
  }
  .through.across {
    height: 200px;
    margin-top: 1rem;
  }
  .face {
    display: flex;
    gap: 0.5rem;
    width: 100%;
    height: 100%;
  }
  .params {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.4rem;
  }
  .steps-kit {
    height: 168px;
  }
  .steps-lead {
    height: 400px;
    margin-top: 1rem;
  }
  .steps-big {
    height: 576px;
    margin-top: 1rem;
  }
  .roll.tall {
    height: 360px;
    margin-top: 1rem;
  }
</style>
