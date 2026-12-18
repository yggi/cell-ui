<!--
  A tuner (yggi/cell-ui#12), lifted in behaviour from yggi/jambot apps/web/src/tune/tuner.svelte.ts @ cd60e46: a tap's
  newest samples looked at every 50 ms in the analysis worker (McLeod's pitch over a frame the pitch needs), the
  pitch held through a few silent looks, and shown as its note, its Hz, and a needle on a cents axis with the band
  counted in tune shaded. A look is skipped while the last is still out, so a slow worker drops looks, never queues them.
-->
<script lang="ts">
  import { tunerSpec } from '../dsp/plot';
  import { HOLD_LOOKS, Held, IN_TUNE_CENTS, LOOK_MS, LOOK_SAMPLES, tuningOf, type Tuning } from '../dsp/tuning';
  import type { Tap } from '../web/tap';
  import { analysis } from '../web/worker';
  import { noteName } from './keys/place';
  import Plot from './Plot.svelte';

  interface Props {
    tap: Tap;
    /** The reference A4, Hz. */
    a4?: number | undefined;
    /** A note to tune to however far (MIDI), or the nearest note when none. */
    target?: number | null | undefined;
    /** Within this many cents is in tune. */
    band?: number | undefined;
    /** How often to look, ms. */
    every?: number | undefined;
    /** How many silent looks a reading stays. */
    hold?: number | undefined;
    name?: ((midi: number) => string) | undefined;
    look?: string | undefined;
    label?: string | undefined;
    /** What is read now, or null: for an app that tunes by it. */
    tuning?: Tuning | null | undefined;
    /** The main thread's time a look took, ms: the samples read and posted. */
    onlook?: ((ms: number) => void) | undefined;
  }

  let {
    tap,
    a4 = 440,
    target = null,
    band = IN_TUNE_CENTS,
    every = LOOK_MS,
    hold = HOLD_LOOKS,
    name = noteName,
    look = 'flat',
    label = 'Tuner',
    tuning = $bindable(null),
    onlook,
  }: Props = $props();

  let heard = $state<{ hz: number; clarity: number } | null>(null);
  const held = $derived(new Held(hold));
  $effect(() => {
    tuning = heard ? tuningOf(heard.hz, a4, target) : null;
  });

  let busy = false;
  const lookOnce = () => {
    if (busy) return;
    const t0 = performance.now();
    const data = new Float32Array(LOOK_SAMPLES);
    tap.read(data);
    busy = true;
    const keeper = held;
    void analysis()
      .pitch(data, tap.sampleRate)
      .then((p) => {
        busy = false;
        if (keeper === held) heard = keeper.look(p);
      });
    onlook?.(performance.now() - t0);
  };
  $effect(() => {
    const timer = setInterval(lookOnce, every);
    return () => clearInterval(timer);
  });

  const spec = $derived(tunerSpec({ band, look }));
  const sources = $derived({ cents: tuning ? tuning.cents : undefined });
  const inTune = $derived(!!tuning && Math.abs(tuning.cents) <= band);
  const words = $derived(tuning ? `${name(tuning.midi)}, ${tuning.cents >= 0 ? '+' : '−'}${Math.abs(tuning.cents).toFixed(0)} cents, ${tuning.hz.toFixed(1)} Hz` : 'No pitch');
</script>

<div class="tuner" class:tune={inTune} role="meter" aria-label={label} aria-valuemin={-50} aria-valuemax={50} aria-valuenow={tuning?.cents ?? 0} aria-valuetext={words}>
  <div class="read" aria-hidden="true">
    <b>{tuning ? name(tuning.midi) : '–'}</b>
    <span>{tuning ? `${tuning.cents >= 0 ? '+' : '−'}${Math.abs(tuning.cents).toFixed(0)}¢` : ''}</span>
    <small>{tuning ? `${tuning.hz.toFixed(1)} Hz` : ''}</small>
  </div>
  <div class="needle"><Plot {spec} {sources} live={false} {label} /></div>
</div>

<style>
  .tuner {
    display: grid;
    grid-template-rows: auto 1fr;
    width: 100%;
    height: 100%;
    color: var(--cell-ui-ink, #d8d4c8);
  }
  .read {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 0.6em;
    font-variant-numeric: tabular-nums;
  }
  .read b {
    font-size: 2em;
    min-width: 2.5ch;
    text-align: center;
  }
  .tune .read b {
    color: var(--cell-ui-beam-core, #fff);
  }
  .read small {
    opacity: 0.7;
  }
  .needle {
    min-height: 2.5rem;
  }
</style>
