<script lang="ts">
  // The ui layer's marks and controls (decision 012), lifted from cell-universe: each drawn once on the controls' look,
  // in the dark defaults or the light ones (`cell-ui-light`).
  import {
    Act,
    Card,
    Chip,
    Choice,
    Count,
    Delta,
    Dot,
    Facts,
    Field,
    Fold,
    Hairline,
    Head,
    KeepButton,
    KeyList,
    Meter,
    NumberField,
    Pill,
    PlayButton,
    Popover,
    Row,
    Section,
    Segmented,
    Slider,
    Spinner,
    Stack,
    Steps,
    Table,
    Tabs,
    type Step,
    type Tone,
  } from '../src/ui';

  let light = $state(false);
  let view = $state<'list' | 'tiles' | 'atlas'>('list');
  let rate = $state<'44100' | '48000' | '96000'>('48000');
  let bpm = $state(120);
  let gain = $state(0.6);
  let playing = $state(false);
  let tab = $state('one');
  let row = $state<string | null>('b');
  let done = $state(1);
  const tones: Tone[] = ['off', 'on', 'ok', 'live', 'look', 'warn'];
  const steps = $derived<Step[]>(
    ['Probe', 'Capture', 'Verify'].map((label, i) => ({
      id: label,
      label,
      says: i < done ? `${label} done` : `${label} the device`,
      state: i < done ? 'done' : i === done ? 'next' : 'later',
      ...(i > done ? { why: 'The step before first' } : {}),
    })),
  );
  const rows = [
    { id: 'a', name: 'Kick', len: '0.42 s' },
    { id: 'b', name: 'Snare', len: '0.31 s' },
    { id: 'c', name: 'Closed hat', len: '0.08 s' },
  ];
</script>

<section class="cell-ui sheet" class:cell-ui-light={light}>
  <Stack gap={5}>
    <Head title="Marks and controls" about="The ui layer's, tier 2">
      {#snippet end()}<label><input type="checkbox" bind:checked={light} /> Light</label>{/snippet}
    </Head>

    <Section title="States" count={tones.length}>
      <Row>
        {#each tones as t (t)}<Pill tone={t}>{t}</Pill>{/each}
        {#each tones as t (t)}<Dot tone={t} title={t} />{/each}
        <Count n={3} /><Count n={12} hot /><Spinner />
      </Row>
    </Section>

    <Section title="Choosing">
      <Row>
        <Segmented
          label="View"
          bind:value={view}
          options={[
            { value: 'list', label: 'List' },
            { value: 'tiles', label: 'Tiles' },
            { value: 'atlas', label: 'Atlas' },
          ]}
        />
        <Choice
          label="Rate"
          bind:value={rate}
          options={[
            { value: '44100', label: '44.1 kHz', hint: 'CD' },
            { value: '48000', label: '48 kHz', hint: 'video' },
            { value: '96000', label: '96 kHz', hint: 'high' },
          ]}
        />
        <Chip>a tag</Chip>
        <Chip pressed onclick={() => {}}>a filter</Chip>
        <Chip guess>a guess</Chip>
        <Popover label="More">
          {#snippet button()}More{/snippet}
          <p>A popover's body: one open at a time.</p>
        </Popover>
      </Row>
    </Section>

    <Section title="Values">
      <Row>
        <Field name="Tempo"><NumberField label="Tempo" value={bpm} min={20} max={300} onchange={(v) => (bpm = v)} /></Field>
        <Field name="Gain"><Slider min={0} max={1} step={0.01} bind:value={gain} aria-label="Gain" /></Field>
        <div style="width: 12rem"><Meter value={gain} label="Gain" text="{Math.round(gain * 100)} %" tone={gain > 0.9 ? 'warn' : gain > 0.75 ? 'look' : undefined} /></div>
        <PlayButton {playing} onplay={() => (playing = true)} onstop={() => (playing = false)} />
        <KeepButton tone="new" onclick={() => {}}>New</KeepButton>
        <KeepButton tone="change" onclick={() => {}}>Overwrite</KeepButton>
      </Row>
    </Section>

    <Section title="Runs">
      <Steps label="Probe a device" {steps} onstep={() => (done = Math.min(3, done + 1))} />
      <Delta
        label="What a keep changes"
        rows={[
          { key: 'g', label: 'Gain', from: '0 dB', to: '+3 dB' },
          { key: 'r', label: 'Rate', from: '44.1 kHz', to: '48 kHz' },
        ]}
      />
    </Section>

    <Section title="Pages">
      <Tabs
        label="Sections"
        bind:value={tab}
        tabs={[
          { id: 'one', label: 'One' },
          { id: 'two', label: 'Two', count: 3 },
        ]}
      >
        {#snippet children(id)}<p>Tab {id}'s pane.</p>{/snippet}
      </Tabs>
      <Table
        label="Sounds"
        columns={[
          { id: 'name', label: 'Name' },
          { id: 'len', label: 'Length', align: 'end' },
        ]}
        {rows}
        key={(r) => r.id}
        bind:selected={row}
        onselect={(k) => (row = k)}
      >
        {#snippet cell(r, c)}{c.id === 'name' ? r.name : r.len}{/snippet}
      </Table>
      <Card title="A card" note="from the demo" says="What it holds, in a line.">
        <Facts facts={[{ text: '3 sounds' }, { text: '0.81 s' }]} dots />
      </Card>
      <Fold title="A fold" sub="a line that opens into its card">
        <p>Opened in place.</p>
      </Fold>
      <Act label="One thing to do" glyph="chevron" onclick={() => {}} />
      <KeyList
        keys={[
          { keys: 'Space', label: 'Play or stop' },
          { keys: '⌘K', label: 'The palette' },
        ]}
      />
      <div style="position: relative; height: 8px"><Hairline intensity="bright" /></div>
    </Section>
  </Stack>
</section>

<style>
  .sheet {
    margin-top: 24px;
    padding: var(--cell-ui-space-5);
    border-radius: 6px;
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    border: 1px solid var(--cell-ui-line);
  }
</style>
