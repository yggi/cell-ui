<script lang="ts">
  // The ui layer's app machinery (decision 013), lifted from cell-universe: a tree of 5,000 rows and a palette of
  // 5,000 commands for #26's bounds (16 ms a key, 8 ms a keystroke), notices, dialogs, tags, facets, a chooser.
  import {
    Chooser,
    DialogHost,
    Dialogs,
    Facets,
    filtered,
    NoticeList,
    Notices,
    Palette,
    Row,
    shown,
    Stack,
    TagEditor,
    Toaster,
    TreeEntry,
    TreeView,
    Waveicon,
    type Facet,
    type PaletteCommand,
    type Picked,
    type TreeNode,
  } from '../src/ui';

  // a tree: 50 folders of 99 pages each, 5,000 rows, all open
  const nodes: TreeNode<null>[] = Array.from({ length: 50 }, (_, f) => ({
    id: `f${f}`,
    label: `Folder ${f + 1}`,
    data: null,
    children: Array.from({ length: 99 }, (_, p) => ({ id: `f${f}p${p}`, label: `Page ${f + 1}.${p + 1}`, data: null })),
  }));
  let closed = $state(new Set<string>());
  let chosen = $state('f0');
  const isOpen = (n: TreeNode<null>) => !closed.has(n.id);
  const toggle = (n: TreeNode<null>) => {
    const next = new Set(closed);
    if (!next.delete(n.id)) next.add(n.id);
    closed = next;
  };

  // a palette of 5,000 commands
  let paletteOpen = $state(false);
  let ran = $state('nothing');
  const commands: PaletteCommand[] = Array.from({ length: 5000 }, (_, i) => ({
    id: `c${i}`,
    label: `${['Open', 'Play', 'Record', 'Rename', 'Export'][i % 5]} item ${i + 1}`,
    group: ['Pages', 'Sounds', 'Devices'][Math.floor((i * 3) / 5000)]!,
    run: () => (ran = `item ${i + 1}`),
  }));

  const notices = new Notices();
  const dialogs = new Dialogs();
  let answer = $state('none');

  let tags = $state<readonly string[]>(['drums', 'loop']);
  const known: [string, number][] = [
    ['bass', 12],
    ['drums', 30],
    ['loop', 8],
    ['pad', 5],
  ];

  // facets over a few sounds
  const sounds = [
    { name: 'Kick', kind: 'drum', key: 'C' },
    { name: 'Snare', kind: 'drum', key: 'D' },
    { name: 'Sub', kind: 'bass', key: 'C' },
    { name: 'Choir', kind: 'pad', key: 'A' },
  ];
  const facets: Facet<(typeof sounds)[number]>[] = [
    { id: 'kind', label: 'Kind', of: (s) => [s.kind] },
    { id: 'key', label: 'Key', of: (s) => [s.key] },
  ];
  let picked = $state<Picked>({});
  let query = $state('');
  const text = (s: (typeof sounds)[number]) => s.name;
  const through = $derived(filtered(sounds, facets, picked, query, text));
  const counted = $derived(shown(sounds, facets, picked, query, text));

  let instrument = $state<string | undefined>(undefined);
  const outline = Uint8Array.from({ length: 28 }, (_, i) => Math.round(255 * Math.abs(Math.sin(i / 3)) * Math.exp(-i / 14)));
</script>

<section class="cell-ui sheet">
  <Stack gap={5}>
    <h2>The ui layer: tree, palette, notices, dialogs</h2>

    <Row>
      <button onclick={() => (paletteOpen = true)}>Palette (5,000 commands)</button>
      <span data-ran={ran}>Ran: {ran}</span>
      <button onclick={() => notices.notify('Saved', 'ok')}>Notify</button>
      <button onclick={() => notices.notify('Could not reach the device', 'error', { label: 'Retry', run: () => {} })}>Notify an error</button>
      <button onclick={async () => (answer = String(await dialogs.ask({ title: 'Delete 3 pages?', body: 'They go to the bin.', danger: true, confirm: 'Delete' })))}>Ask</button>
      <button onclick={async () => (answer = String(await dialogs.text({ title: 'Rename', label: 'Name', value: 'Kick', check: (t) => (t.trim() ? null : 'A name, please') })))}>
        Text
      </button>
      <span data-answer={answer}>Answer: {answer}</span>
    </Row>

    <div class="tree" data-tree>
      <TreeView {nodes} label="Library" {isOpen} {toggle} onactivate={(n) => (chosen = n.id)} selected={(n) => n.id === chosen}>
        {#snippet row(n, { depth })}<TreeEntry title={n.label} subtitle={depth ? undefined : '99 pages'} count={n.children?.length} />{/snippet}
      </TreeView>
    </div>

    <TagEditor {tags} {known} onchange={(t) => (tags = t)} />
    <Facets facets={counted} bind:picked bind:query shown={through.length} total={sounds.length} noun="sounds" />
    <p>{through.map((s) => s.name).join(', ') || 'none'}</p>
    <Row>
      <Chooser
        label="Instrument"
        value={instrument}
        onchange={(id) => (instrument = id)}
        items={[
          { id: 'piano', label: 'Piano', group: 'Keys' },
          { id: 'organ', label: 'Organ', group: 'Keys' },
          { id: 'sub', label: 'Sub bass', group: 'Bass', tags: ['synth'] },
        ]}
      />
      <Waveicon {outline} />
    </Row>
    <NoticeList {notices} />
  </Stack>
  <Palette {commands} bind:open={paletteOpen} />
  <Toaster {notices} />
  <DialogHost {dialogs} />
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
  h2 {
    margin: 0;
  }
  .tree {
    height: 240px;
    overflow: auto;
    border: 1px solid var(--cell-ui-line);
  }
</style>
