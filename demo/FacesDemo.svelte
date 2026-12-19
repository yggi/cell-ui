<script lang="ts">
  // The ui layer's device faces (decision 014), lifted from cell-universe: readings, lamps, a status grid, a matrix,
  // a device's lights, a patch's picture and a transposition, in the dark defaults or the light ones; and a
  // device's face (decision 016), the face contract's phone, as it fits its pane and at its own 320 x 240.
  import {
    DeviceFace,
    Gauge,
    Head,
    Lamp,
    LedGrid,
    Matrix,
    PatchIcon,
    Section,
    Stack,
    StatusGrid,
    Transpose,
    layoutPanel,
    type Face,
    type FacePanel,
    type FacePanelNode,
    type MatrixAxis,
    type StatusItem,
    type Tone,
  } from '../src/ui';
  import vectors from '../src/ui/face.vectors.json';

  type Node = Omit<FacePanelNode, 'children'> & { readonly label?: string; readonly children?: readonly Node[] };
  type Part = Omit<FacePanel, 'children'> & { readonly children: readonly Node[] };
  const phone = vectors.faces.phone as unknown as Face<Part>;
  let chosen = $state(phone.chosen);
  const labels = (p: Part) => p.children.flatMap((c) => (c.group !== undefined ? (c.children ?? []).map((k) => k.label ?? '') : [c.label ?? '']));

  let light = $state(false);
  let semitones = $state(0);
  let seen = $state(false);
  const tones: Tone[] = ['off', 'on', 'ok', 'live', 'look', 'warn'];
  const items: StatusItem[] = [
    { id: 'clock', label: 'Clock', tone: 'live', says: 'Running at 120 BPM', value: '120', unit: 'BPM', level: 0.5, group: 'play', icon: 'play' },
    {
      id: 'cpu',
      label: 'Load',
      tone: 'look',
      says: 'The audio thread is busy',
      value: '71',
      unit: '%',
      level: 0.71,
      group: 'play',
      actions: [{ label: 'Lighten', run: () => {} }],
    },
    { id: 'sync', label: 'Sync', tone: 'on', busy: true, says: 'Reading the folder', value: '12 of 40', group: 'library' },
    { id: 'disk', label: 'Space', tone: 'warn', says: 'The library is nearly full', value: '96 %', group: 'library', open: () => {} },
    { id: 'midi', label: 'MIDI', tone: 'ok', says: 'Two ports open', value: '2' },
  ];
  const rows: MatrixAxis[] = [
    { id: 'use', label: 'Use' },
    { id: 'edit', label: 'Edit', note: 'by its tool' },
    { id: 'manage', label: 'Manage', lit: 'look', why: 'A firmware is waiting' },
  ];
  const columns: MatrixAxis[] = [
    { id: 'synth', label: 'Synth', note: 'two voices' },
    { id: 'drums', label: 'Drums', lit: 'moment' },
    { id: 'fx', label: 'Effects', note: 'a guess', noted: true },
  ];
  // an 8 × 8 grid of lights, a diagonal in the pitch hues
  const leds = Uint8Array.from({ length: 8 * 8 * 3 }, (_, i) => {
    const cell = Math.floor(i / 3);
    const [x, y] = [cell % 8, Math.floor(cell / 8)];
    return x === y || x + y === 7 ? [255, 120, 40][i % 3]! : (x + y) % 5 === 0 ? [40, 90, 255][i % 3]! : 0;
  });
  const steps = [
    { by: -12, label: '−8va' },
    { by: -7, label: '−5th' },
    { by: 0, label: '0' },
    { by: 7, label: '+5th' },
    { by: 12, label: '+8va' },
  ];
  const names = [
    'unison',
    'minor second',
    'major second',
    'minor third',
    'major third',
    'fourth',
    'tritone',
    'fifth',
    'minor sixth',
    'major sixth',
    'minor seventh',
    'major seventh',
  ];
  const interval = (s: number) => {
    const n = Math.abs(s);
    const word = `${Math.floor(n / 12) ? `${Math.floor(n / 12)} octave${n >= 24 ? 's' : ''}${n % 12 ? ' and a ' : ''}` : ''}${n % 12 || !n ? names[n % 12] : ''}`;
    return s === 0 ? 'unison' : `${word} ${s > 0 ? 'up' : 'down'}`;
  };
</script>

{#snippet part(_name: string, panel: Part)}
  <div class="part">
    {#each labels(panel) as l, i (i)}<span class="control">{l}</span>{/each}
  </div>
{/snippet}
{#snippet drawn(_name: string, panel: Part)}
  <div class="drawn">
    {#each layoutPanel(panel, { x: 0, y: 0, w: 320, h: 140 }, 4) as at, i (i)}
      <span class="control" style:left="{at.x}px" style:top="{at.y}px" style:width="{at.w}px" style:height="{at.h}px">{labels(panel)[i]}</span>
    {/each}
  </div>
{/snippet}

<section class="cell-ui sheet" class:cell-ui-light={light}>
  <Stack gap={5}>
    <Head title="Device faces" about="The ui layer's, tier 4">
      {#snippet end()}<label><input type="checkbox" bind:checked={light} /> Light</label>{/snippet}
    </Head>

    <Section title="Gauges and lamps" count={tones.length}>
      <div class="gauges">
        {#each tones as t (t)}<Gauge label={t} tone={t} says="A gauge {t}" value="42" unit="ms" detail="a line under it" level={0.42} />{/each}
        <Gauge label="busy" tone="on" busy says="At work" value="3" unit="of 9" />
      </div>
      <div class="lamps">
        {#each tones as t (t)}<Lamp label={t} tone={t} says="A lamp {t}" value={t === 'off' ? '' : 'on'} seen={t === 'look' && seen} onopen={() => (seen = true)} />{/each}
        <Lamp label="busy" tone="on" busy says="At work" value="…" />
      </div>
    </Section>

    <Section title="Status">
      <StatusGrid
        {items}
        large={['clock', 'cpu']}
        groups={[
          { id: 'play', title: 'Playing' },
          { id: 'library', title: 'Library' },
        ]}
      />
    </Section>

    <Section title="A matrix">
      <Matrix label="A device's uses by its roles" {rows} {columns}>
        {#snippet cell(r, c)}<span class="mark">{r.id === 'manage' && c.id === 'fx' ? '—' : '✓'}</span>{/snippet}
      </Matrix>
    </Section>

    <Section title="A device's face">
      <div class="row faces">
        <div class="fits" aria-label="The face fitting its pane"><DeviceFace face={phone} bind:value={chosen} {part} /></div>
        <div aria-label="The face at 320 by 240"><DeviceFace face={phone} bind:value={chosen} part={drawn} size={{ width: 320, height: 240 }} gap={4} /></div>
      </div>
    </Section>

    <Section title="Lights, a patch, a transposition">
      <div class="row">
        <div class="leds"><LedGrid width={8} height={8} rgb={leds} label="A pad grid's lights" /></div>
        <PatchIcon
          title="A bright pluck"
          hue={200}
          width={80}
          height={48}
          sketch={{
            waves: [
              { shape: 'saw', level: 1 },
              { shape: 'square', level: 0.4 },
            ],
            noise: 0.3,
            filter: { kind: 'low', frequency: 0.7, resonance: 0.6 },
            amp: { attack: 0, decay: 0.3, sustain: 0.2, release: 0.4 },
          }}
        />
        <PatchIcon
          title="A slow pad"
          width={80}
          height={48}
          sketch={{
            waves: [{ shape: 'sine', level: 1 }],
            noise: 0,
            filter: { kind: 'band', frequency: 0.3, resonance: 0 },
            amp: { attack: 0.9, decay: 0.2, sustain: 0.8, release: 0.9 },
          }}
        />
        <Transpose label="Transpose" value={semitones} onchange={(v) => (semitones = v)} {steps} name={interval} />
        <Transpose label="Transpose" compact value={semitones} onchange={(v) => (semitones = v)} {steps} name={interval} />
      </div>
    </Section>
  </Stack>
</section>

<style>
  .faces {
    align-items: start;
  }
  .fits {
    width: 420px;
  }
  .part {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .drawn {
    position: relative;
    height: 100%;
  }
  .control {
    display: grid;
    place-items: center;
    min-width: 48px;
    min-height: 28px;
    border: 1px solid var(--cell-ui-line);
    border-radius: 4px;
    font-size: 0.7rem;
  }
  .drawn .control {
    position: absolute;
    min-width: 0;
    min-height: 0;
    box-sizing: border-box;
  }
  .sheet {
    margin-top: 24px;
    padding: var(--cell-ui-space-5);
    border-radius: 6px;
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    border: 1px solid var(--cell-ui-line);
  }
  .gauges,
  .lamps {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: var(--cell-ui-space-3);
    margin-bottom: var(--cell-ui-space-3);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--cell-ui-space-4);
  }
  .leds {
    width: 120px;
  }
</style>
