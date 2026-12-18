<script lang="ts">
  // The live widgets and the atlas (decision 014), lifted from cell-universe: a recorder's flow and many lanes on a
  // struck tone, and an atlas of made-up sounds.
  import { onMount } from 'svelte';
  import { Head, Section, Stack } from '../src/ui';
  import { onFrames } from '../src/web/frames';
  import { functionTap } from '../src/web/tap';
  import { Atlas, AtlasMini, LevelLanes, LiveFlow, type AtlasPoint, type Clip, type FlowHistory, type FlowSpan, type Lane } from '../src/widgets';

  const RATE = 48000;
  // a struck tone every 1.6 s, decaying; each channel a little later and quieter than the one before
  const hit = (t: number, ch = 0) => {
    const u = (t - ch * 0.4) % 1.6;
    if (u < 0) return 0;
    const env = u < 0.005 ? u / 0.005 : Math.exp(-(u - 0.005) / 0.35);
    return env * (0.9 - ch * 0.2) * Math.sin(2 * Math.PI * 220 * (1 + ch * 0.25) * t);
  };
  // an hour on, so the minute before the page opened has sounded too
  const now = () => performance.now() / 1000 + 3600;
  const tap = functionTap(RATE, 2, hit, now);

  // the flow's history: a min and a max every 50 ms, the last 30 s
  const SECONDS = 30;
  const BLOCK = 0.05;
  const BLOCKS = SECONDS / BLOCK;
  const PER = 64;
  const blockOf = (b: number, ch = 0): number => {
    let top = 0;
    for (let i = 0; i < PER; i++) top = Math.max(top, Math.abs(hit((b + i / PER) * BLOCK, ch)));
    return top;
  };
  let history = $state.raw<FlowHistory>();
  let trigger = $state<number | null>(-24);
  let clip = $state<Clip>(null);
  let gain = $state(0);
  const spans: FlowSpan[] = [
    { key: 'a', from: 9.6, to: 8.4, tone: 'kept', label: 'A', name: 'A kept slice' },
    { key: 'b', from: 4.8, to: 3.6, tone: 'held', label: 'B', chosen: true },
    { key: 'c', from: 25, to: 23.8, tone: 'soon', keep: false, label: 'C' },
  ];

  // the lanes: four channels' peaks, 20 a second over the last minute
  const PER_SECOND = 20;
  const RING = 60 * PER_SECOND;
  const rings = [0, 1, 2, 3].map(() => new Float32Array(RING));
  let lanes = $state.raw<Lane[]>([]);
  let clipped = $state<string[]>([]);

  onMount(() => {
    const t0 = Math.floor(now() / BLOCK);
    const minmax = new Float32Array(BLOCKS * 2);
    let written = t0 - BLOCKS;
    let laneEnd = Math.floor(now() * PER_SECOND) - RING;
    return onFrames(
      () => {
        const b = Math.floor(now() / BLOCK);
        for (; written < b; written++) {
          minmax.copyWithin(0, 2);
          const top = blockOf(written);
          minmax[BLOCKS * 2 - 2] = -top;
          minmax[BLOCKS * 2 - 1] = top;
        }
        history = { minmax, blockSeconds: BLOCK, newest: now() - b * BLOCK };
        const e = Math.floor(now() * PER_SECOND);
        for (; laneEnd < e; laneEnd++) for (let ch = 0; ch < 4; ch++) rings[ch]![((laneEnd % RING) + RING) % RING] = blockOf(laneEnd, ch);
        lanes = rings.map((ring, ch) => ({
          label: `In ${ch + 1}`,
          ring,
          end: laneEnd,
          level: rings[ch]![(((laneEnd - 1) % RING) + RING) % RING]!,
          ...(ch < 2 ? { scope: { source: tap, channel: ch } } : {}),
        }));
      },
      () => 50,
    );
  });

  // an atlas of 600 sounds: short ones up, noisy ones left, coloured by their place
  const words = ['kick', 'snare', 'hat', 'pad', 'bass', 'vox'];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const points: AtlasPoint[] = Array.from({ length: 600 }, (_, i) => {
    const w = i % words.length;
    const u = Math.min(1, Math.max(0, w / (words.length - 1) + (rnd() - 0.5) * 0.3));
    const v = Math.min(1, Math.max(0, (w % 3) / 2 + (rnd() - 0.5) * 0.4));
    const hue = Math.round(u * 300);
    return { key: `s${i}`, u, v, seconds: 0.1 + v * 8 * rnd(), colour: `hsl(${hue} 70% 60%)`, weight: rnd(), label: `${words[w]} ${i}`, word: words[w]!, hue };
  });
  let chosen = $state<string>();
  const ticked = new Set<string>();
</script>

<section class="cell-ui sheet">
  <Stack gap={5}>
    <Head title="Live and the atlas" about="Widgets lifted with tier 4" />

    <Section title="A recorder's flow: the scope, the history, the meter">
      <div class="flow">
        <LiveFlow source={tap} {history} seconds={SECONDS} {spans} bind:trigger bind:clip {gain} label="The input's flow" onchoose={() => {}} />
      </div>
      <label>Gain <input type="range" min={-12} max={12} step={1} bind:value={gain} /> {gain} dB</label>
    </Section>

    <Section title="Many lanes">
      <div class="lanes"><LevelLanes {lanes} perSecond={PER_SECOND} label="Four inputs" bind:clipped /></div>
    </Section>

    <Section title="An atlas">
      <div class="atlas">
        <Atlas {points} label="600 sounds" {chosen} ticked={(k) => ticked.has(k)} onchoose={(k) => (chosen = k)} />
      </div>
      <AtlasMini {points} size={48} />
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
  .flow {
    height: 160px;
  }
  .lanes {
    height: 200px;
  }
  .atlas {
    height: 420px;
  }
</style>
