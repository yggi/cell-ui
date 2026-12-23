<script lang="ts">
  // The ui layer (decision 009): the bare controls as `controls.css` draws them, the glyphs, and the six arrangements
  // of the layout set, in the dark defaults or the light ones (`cell-ui-light`); the played controls (decision 010),
  // several at once under several fingers.
  import '../src/ui/controls.css';
  import '../src/ui/layout.css';
  import { Bar, ChoiceKnob, Fader, FrontPanel, GLYPHS, Glyph, Grid, Knob, Pane, PanelModule, Row, Split, Stack, Toggle, XYPad, Zones, type GlyphName } from '../src/ui';

  import { Keys, keyStops, noteName } from '../src/widgets';

  let light = $state(false);
  let pick = $state('list');
  let level = $state(40);
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  let knobs = $state([0.2, 0.5, 0.8]);
  let faders = $state([0.3, 0.7]);
  let xy = $state({ x: 0.4, y: 0.6 });
  let held = $state(false);
  let flipped = $state(true);
  // decision 023: a pan centred and notched, a choice turned, a latch slid
  let pan = $state(0.5);
  let order = $state<'up' | 'down' | 'up-down' | 'random'>('up');
  let latch = $state(false);
  const ORDERS = [
    { value: 'up' as const, label: 'up' },
    { value: 'down' as const, label: 'down' },
    { value: 'up-down' as const, label: 'up-down' },
    { value: 'random' as const, label: 'random' },
  ];
  let hands = $state(0);
  const hand = { onpress: () => hands++, onlift: () => hands-- };
  // a front panel (decision 021): two modules, their controls slots 1 … 4, turned here as a controller learned to them would
  let synth = $state([0.4, 0.3]);
  let echo = $state(0.5);
  let panelLevel = $state(0.8);
  let panel = $state<ReturnType<typeof FrontPanel>>();
  let turnedLast = $state('');
  // zones (decision 022): a keyboard split over two instruments, on its keys; a spectrum in three bands, 20 Hz to 20 kHz
  const stops = keyStops(36, 84);
  let split = $state([stops.find((s) => s.note === 60)!.at]);
  const splitName = (x: number) => noteName(stops.reduce((a, s) => (Math.abs(s.at - x) < Math.abs(a.at - x) ? s : a)).note);
  const hz = (x: number) => 20 * 1000 ** x;
  const shareOf = (f: number) => Math.log(f / 20) / Math.log(1000);
  const crossed = [shareOf(200), shareOf(2500)];
  let bands = $state([...crossed]);
  const hzWords = (x: number) => (hz(x) < 1000 ? `${Math.round(hz(x))} Hz` : `${(hz(x) / 1000).toFixed(1)} kHz`);
  const hump = Array.from({ length: 101 }, (_, i) => `${i},${100 - 45 * Math.exp(-(((i - 30) / 18) ** 2)) - 30 * Math.exp(-(((i - 62) / 14) ** 2)) - 8}`).join(' ');
</script>

<section class="cell-ui sheet" class:cell-ui-light={light}>
  <Bar>
    <h2>The ui layer: controls and the layout set</h2>
    {#snippet end()}
      <label><input type="checkbox" bind:checked={light} /> Light</label>
    {/snippet}
  </Bar>

  <Stack gap={4}>
    <Row>
      <button>Button</button>
      <button class="primary">Primary</button>
      <button class="ghost">Ghost</button>
      <button class="danger">Delete</button>
      <button disabled>Disabled</button>
      <button aria-busy="true">Saving</button>
      <button aria-pressed="true">Pressed</button>
    </Row>
    <Row>
      <input placeholder="A field" />
      <input type="search" placeholder="Search" />
      <input type="number" value="120" />
      <select><option>A select</option><option>Another</option></select>
      <label><input type="checkbox" checked /> A box</label>
      <label><input type="radio" checked /> A dot</label>
      <input type="range" min="0" max="100" bind:value={level} />
    </Row>
    <Row>
      <div class="seg" role="group" aria-label="View">
        {#each ['list', 'tiles', 'atlas'] as v (v)}
          <button aria-pressed={pick === v} onclick={() => (pick = v)}>{v}</button>
        {/each}
      </div>
      <span class="cell-ui-chip">a tag</span>
      <button class="cell-ui-chip" aria-pressed="true">a filter</button>
      <span class="cell-ui-chip guess">a guess</span>
      <span class="cell-ui-count">3</span>
      <span class="cell-ui-count hot">12</span>
      {#each ['off', 'on', 'ok', 'look', 'warn'] as t (t)}<span class="cell-ui-dot {t}" title={t}></span>{/each}
    </Row>
    <Row gap={3}>
      {#each Object.keys(GLYPHS) as g (g)}<span title={g}><Glyph shape={g as GlyphName} /></span>{/each}
    </Row>

    <Row gap={4}>
      {#each knobs as v, i (i)}
        <Knob value={v} label="Knob {i + 1}" readout={String(Math.round(v * 127))} tint={i === 2 ? '#ffb224' : undefined} onmove={(x) => (knobs[i] = clamp01(x))} {...hand} />
      {/each}
      <div class="faders">
        {#each faders as v, i (i)}<Fader value={v} label="Fader {i + 1}" onmove={(x) => (faders[i] = clamp01(x))} {...hand} />{/each}
      </div>
      <XYPad x={xy.x} y={xy.y} label="XY" onmove={(to) => (xy = { x: clamp01(to.x ?? xy.x), y: clamp01(to.y ?? xy.y) })} {...hand} />
      <Toggle kind="button" on={held} label="Held" onmove={(x) => (held = x > 0)} />
      <Toggle kind="switch" on={flipped} label="Flipped" tint="#3ddc84" onmove={(x) => (flipped = x > 0)} />
      <Knob
        value={pan}
        label="Pan"
        centre={0.5}
        rest={0.5}
        readout={pan === 0.5 ? 'C' : pan < 0.5 ? `L${Math.round((0.5 - pan) * 200)}` : `R${Math.round((pan - 0.5) * 200)}`}
        onmove={(x) => (pan = x)}
      />
      <ChoiceKnob label="Order" options={ORDERS} value={order} onchange={(v) => (order = v)} />
      <Toggle kind="switch" look="slide" on={latch} label="Latch" onmove={(x) => (latch = x > 0)} />
      <span class="num">
        {knobs.map((k) => Math.round(k * 127)).join(' ')} · {faders.map((f) => f.toFixed(2)).join(' ')} · {xy.x.toFixed(2)}, {xy.y.toFixed(2)} · pan {pan.toFixed(2)} · {order} · latch
        {latch ? 'on' : 'off'} · held {hands}
      </span>
    </Row>

    <FrontPanel bind:this={panel}>
      <PanelModule name="Saw bass" kind="instrument" tint="#4c9aff" pinned lit>
        <Knob value={synth[0]!} label="cutoff" onmove={(x) => (synth[0] = clamp01(x))} />
        <Knob value={synth[1]!} label="res" onmove={(x) => (synth[1] = clamp01(x))} />
        <Fader value={panelLevel} label="level" onmove={(x) => (panelLevel = clamp01(x))} />
      </PanelModule>
      <PanelModule name="Tape echo" kind="processor" tint="#ffb224" onclose={() => {}}>
        <Knob value={echo} label="mix" onmove={(x) => (echo = clamp01(x))} />
      </PanelModule>
    </FrontPanel>
    <Row gap={2}>
      {#each [1, 2, 3, 4] as n (n)}<button type="button" onclick={() => (turnedLast = panel?.turn(n, { by: 0.1 })?.label ?? 'none')}>Slot {n} +0.1</button>{/each}
      <span class="num">turned: {turnedLast}</span>
    </Row>

    <Zones
      label="Split"
      zones={[
        { name: 'left hand', tint: '#4c9aff' },
        { name: 'right hand', tint: '#3ddc84' },
      ]}
      edges={split}
      stops={stops.map((s) => s.at)}
      read={splitName}
      onmove={(i, x) => (split[i] = x)}
    >
      <Keys low={36} high={84} fit={false} height="96px" label="Split keys" onnote={() => {}} />
    </Zones>
    <Zones
      label="Crossover"
      zones={[
        { name: 'low', tint: '#4c9aff' },
        { name: 'mid', tint: '#3ddc84' },
        { name: 'high', tint: '#ffb224' },
      ]}
      edges={bands}
      rest={crossed}
      read={hzWords}
      onmove={(i, x) => (bands[i] = x)}
    >
      <svg class="spectrum" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,100 {hump} 100,100" /></svg>
    </Zones>
    <Zones label="A readout" zones={[{ name: 'soft' }, { name: 'loud', tint: '#ffb224' }]} edges={[0.7]} read={(x) => String(Math.round(x * 127))} />

    <Split shares={[1, 2]} gap={3}>
      {#snippet start()}<div class="box">A split's part</div>{/snippet}
      {#snippet end()}<div class="box">Twice the share, a column once either is under 16rem</div>{/snippet}
    </Split>
    <Grid gap={3} min="9rem" tag="ul">
      {#each Array.from({ length: 7 }, (_, i) => i + 1) as n (n)}<li class="box">Card {n}</li>{/each}
    </Grid>
    <Pane max="6rem">
      <Stack gap={2}>
        {#each Array.from({ length: 12 }, (_, i) => i + 1) as n (n)}<div>A pane's line {n}, scrolled inside it</div>{/each}
      </Stack>
    </Pane>
  </Stack>
</section>

<style>
  .spectrum {
    display: block;
    width: 100%;
    height: 96px;
    fill: var(--cell-ui-soft);
    opacity: 0.5;
  }
  .sheet {
    margin-top: 24px;
    padding: var(--cell-ui-space-5);
    border-radius: 6px;
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    border: 1px solid var(--cell-ui-line);
  }
  h2 {
    margin: 0;
  }
  .faders {
    display: flex;
    gap: var(--cell-ui-space-3);
  }
  .num {
    font: 12px var(--cell-ui-mono);
    color: var(--cell-ui-soft);
  }
  .box {
    padding: var(--cell-ui-space-4);
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-raise);
  }
</style>
