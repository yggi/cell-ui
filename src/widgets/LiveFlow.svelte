<script lang="ts">
  // Lifted from yggi/cell-universe src/ui/LiveFlow.svelte @ ade2198.
  // What is coming in and what came in, as one picture (cell-universe decision 093, here decision 014): a fast scope of
  // the last few milliseconds at the right, flowing left into the history of what has sounded, its age compressed by
  // its log so the last second is wide and the oldest still there; the spans over it (the slices) in their standings;
  // the meter at the far right, so everything flows the one way. Levels are drawn by their decibels mirrored about the
  // middle (`dsp/levels.ts`), so the trigger is one line across the scope, the history and the meter, dragged from any
  // of them. The meter runs from blue (silent) through green and amber to red (clipping), says its level in dB and
  // latches a clip: the input's own, or only the gain's. The slices kept that the history has let go stay at its left,
  // side by side, the history starting on their right (cell-universe decision 110); held, the history stands still and
  // says so while the scope and the meter run on. Drawn on the one frame loop, 30 a second at most; its meter cell-ui's
  // `Ballistics`, the peak held 1.5 s and then falling 20 dB a second.
  import { onMount } from 'svelte';
  import { Ballistics, dbOf } from '../dsp/level';
  import { FLOOR, ZONES, ageOfX, ageWord, dbAt, dbWord, heightOf, reach, ticksIn, xOfAge } from '../dsp/levels';
  import { clamp } from '../ui/num';
  import { follow } from '../ui/pointer';
  import { onThemeChange } from '../web/canvas';
  import { onFrames } from '../web/frames';
  import { drawMeter, fitContext, tonesOf, type Tones } from '../web/meter';
  import type { Tap } from '../web/tap';
  import type { Clip, FlowHistory, FlowKept, FlowSpan, FlowWords } from './types';

  let {
    source,
    gain = 0,
    history,
    seconds,
    spans = [],
    kept = [],
    paused = false,
    writing,
    trigger = $bindable(null),
    range = [-60, -6],
    clip = $bindable(null),
    level = $bindable(-Infinity),
    scopeMs = 40,
    compact = false,
    label,
    words = {},
    onchoose,
  }: {
    source?: Tap | undefined;
    /** dB applied to what is drawn and metered: the recorder's gain. */
    gain?: number | undefined;
    history?: FlowHistory | undefined;
    /** The history's span, seconds: its left edge. */
    seconds: number;
    spans?: readonly FlowSpan[] | undefined;
    /** The keep area: slices let go by the history that stay in view, oldest first. */
    kept?: readonly FlowKept[] | undefined;
    /** The history held still: nothing goes into it. */
    paused?: boolean | undefined;
    /** Seconds ago a take under way began: shaded to now. */
    writing?: number | undefined;
    /** The trigger, dBFS, or null for none; dragged on its line. */
    trigger?: number | null | undefined;
    range?: readonly [number, number] | undefined;
    clip?: Clip | undefined;
    /** The meter's level now, dBFS after the gain. */
    level?: number | undefined;
    scopeMs?: number | undefined;
    /** Small: no labels, no meter's words, nothing to drag. */
    compact?: boolean | undefined;
    label: string;
    words?: FlowWords | undefined;
    onchoose?: ((key: string | number) => void) | undefined;
  } = $props();

  let box = $state<HTMLDivElement>();
  let pic = $state<HTMLCanvasElement>();
  let bar = $state<HTMLCanvasElement>();
  let width = $state(0);
  let height = $state(0);
  /** The history's width: what the scope leaves. */
  const scopeW = $derived(Math.max(48, Math.round(width * (compact ? 0.16 : 0.2))));
  /** The keep area's width: a cell a slice kept, up to 64 px each and a third of the field at most. */
  const keepW = $derived(kept.length ? Math.round(Math.min((width - scopeW) / 3, kept.length * (compact ? 24 : 64))) : 0);
  const cellW = $derived(kept.length ? keepW / kept.length : 0);
  const histW = $derived(Math.max(0, width - scopeW - keepW));
  const mid = $derived(height / 2);
  const x = (age: number) => keepW + xOfAge(age, seconds, histW);
  const placed = $derived(
    spans.map((s) => {
      // clear of the keep area: what the history is letting go is cut at its left edge
      const a = Math.max(keepW, x(s.from));
      const b = s.to <= 0 ? keepW + histW : x(s.to);
      return { s, left: a, width: Math.max(3, b - a) };
    }),
  );
  // the ticks far enough apart to read, and clear of now
  const ticks = $derived.by(() => {
    if (compact) return [];
    const out: { t: number; at: number }[] = [];
    let last = keepW + histW - 56;
    for (const t of ticksIn(seconds)) {
      const at = x(t);
      if (at <= last - 44 && at > keepW + 24) ((last = at), out.push({ t, at }));
    }
    return out;
  });
  const trigY = $derived(trigger === null ? 0 : reach(trigger) * mid);
  let readout = $state(-Infinity);
  const sliceSaid = (k: { readonly label?: string; readonly name?: string; readonly tone?: string }) =>
    words.slice?.(k) ??
    `${k.label ? `Slice ${k.label}` : 'A slice'}${k.tone === 'limbo' ? ' in limbo: dropped once another is chosen' : k.tone === 'kept' ? ' kept' : ''}${k.name ? `, ${k.name}` : ''}`;
  const clipSaid = (c: Clip) =>
    words.clipSaid?.(c) ?? (c === 'input' ? 'The input clipped: press to clear' : c === 'gain' ? 'Over full scale after the gain: press to clear' : 'No clip');
  const clipWhy = (c: Clip) =>
    words.clipWhy?.(c) ??
    (c === 'input'
      ? 'The input itself clipped: lower the source or its interface.'
      : c === 'gain'
        ? 'Over full scale after the gain: the take is whole, the gain would clip it.'
        : 'No clip since the last clear');

  // colours, from the tokens, read again when the theme might have changed
  let tone: Tones = { text: '#ddd', soft: '#999', faint: '#666', line: '#333', cool: '#5cc8ff', ok: '#3c3', look: '#fa0', danger: '#f44' };
  const tones = () => box && (tone = tonesOf(box));

  onMount(() => {
    tones();
    const theme = onThemeChange(tones);
    const sizes = new ResizeObserver(() => {
      width = box?.clientWidth ?? 0;
      height = box?.clientHeight ?? 0;
    });
    if (box) sizes.observe(box);
    let metered = -Infinity;
    let shown = -Infinity;
    let held = -Infinity;
    let scope = new Float32Array(0);
    let other = new Float32Array(0);
    const meterBuf = new Float32Array(4096);
    const loud = new Float32Array(4096);
    const meter = new Ballistics({ holdMs: 1500, fallDbPerS: 20 });
    const frame = (t: number, dtMs: number) => {
      const dt = Math.min(0.2, dtMs / 1000);
      const k = 10 ** (gain / 20);
      // the meter: the newest 4096 samples of each channel, 20 times a second, so none goes unread at 48 kHz
      if (source && t - metered >= 50) {
        const since = metered === -Infinity ? 0 : t - metered;
        metered = t;
        loud.fill(0);
        for (let c = 0; c < source.channels; c++) {
          source.read(meterBuf, c);
          for (let i = 0; i < meterBuf.length; i++) loud[i] = Math.max(loud[i]!, Math.abs(meterBuf[i]!));
        }
        let raw = 0;
        for (let i = 0; i < loud.length; i++) raw = Math.max(raw, loud[i]!);
        if (raw >= 0.999) clip = 'input';
        else if (raw * k >= 1 && clip !== 'input') clip = 'gain';
        const m = meter.step(loud, since, k);
        level = dbOf(raw * k);
        held = m.holdDb;
        readout = held;
      }
      if (!source) level = -Infinity;
      // the meter falls 20 dB a second and jumps up at once
      shown = Math.max(level, (shown === -Infinity ? FLOOR : shown) - 20 * dt);
      draw(k);
      drawBar(shown, held);
    };
    function draw(k: number) {
      if (!width || !height) return;
      const f = fitContext(pic);
      if (!f) return;
      const { g } = f;
      const m = height / 2;
      // the zones' lines, faint: where a level turns
      g.fillStyle = tone.line;
      for (const db of [ZONES.silent, ZONES.look, ZONES.hot]) {
        const h = reach(db) * m;
        g.fillRect(0, m - h, width, 1);
        g.fillRect(0, m + h, width, 1);
      }
      g.fillRect(0, m, width, 1);
      // the history: each column the loudest of the blocks its ages hold
      const hst = history;
      if (hst && hst.minmax.length) {
        const n = hst.minmax.length / 2;
        g.fillStyle = tone.soft;
        let prevAge = seconds;
        for (let px = 0; px < histW; px++) {
          const ageR = ageOfX(px + 1, seconds, histW);
          const ageL = prevAge;
          prevAge = ageR;
          let b0 = Math.floor(n - 1 - (ageL - hst.newest) / hst.blockSeconds);
          let b1 = Math.ceil(n - 1 - (ageR - hst.newest) / hst.blockSeconds);
          if (b1 < 0 || b0 > n - 1) continue;
          b0 = Math.max(0, b0);
          b1 = Math.min(n - 1, Math.max(b0, b1));
          let top = 0;
          for (let b = b0; b <= b1; b++) top = Math.max(top, Math.abs(hst.minmax[b * 2]!), Math.abs(hst.minmax[b * 2 + 1]!));
          const h = reach(dbOf(top)) * m;
          if (h > 0.5) g.fillRect(keepW + px, m - h, 1, h * 2);
        }
      }
      // the keep area: each slice kept squeezed into its cell, the loudest of its blocks a column
      for (let i = 0; i < kept.length; i++) {
        const k = kept[i]!;
        const n = k.minmax.length / 2;
        const x0 = Math.round(i * cellW);
        const x1 = Math.round((i + 1) * cellW) - 2;
        g.fillStyle = k.tone === 'limbo' ? tone.danger : tone.text;
        for (let px = x0; px < x1 && n; px++) {
          const a = Math.floor(((px - x0) / (x1 - x0)) * n);
          const b = Math.max(a + 1, Math.floor(((px - x0 + 1) / (x1 - x0)) * n));
          let top = 0;
          for (let j = a; j < b && j < n; j++) top = Math.max(top, Math.abs(k.minmax[j * 2]!), Math.abs(k.minmax[j * 2 + 1]!));
          const h = reach(dbOf(top)) * m;
          if (h > 0.5) g.fillRect(px, m - h, 1, h * 2);
        }
      }
      if (keepW) ((g.fillStyle = tone.faint), g.fillRect(keepW - 1, 0, 1, height));
      // the scope: the last few milliseconds, drawn fast and bright
      if (source) {
        const want = Math.min(32768, Math.max(64, Math.round((scopeMs / 1000) * source.sampleRate)));
        if (scope.length !== want) ((scope = new Float32Array(want)), (other = new Float32Array(want)));
        source.read(scope, 0);
        if (source.channels > 1) {
          source.read(other, 1);
          for (let i = 0; i < want; i++) if (Math.abs(other[i]!) > Math.abs(scope[i]!)) scope[i] = other[i]!;
        }
        g.fillStyle = tone.text;
        const per = want / scopeW;
        for (let px = 0; px < scopeW; px++) {
          let lo = 0;
          let hi = 0;
          for (let i = Math.floor(px * per), e = Math.min(want, Math.floor((px + 1) * per) + 1); i < e; i++) {
            const v = scope[i]! * k;
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          const yHi = m - heightOf(hi) * m;
          const yLo = m - heightOf(lo) * m;
          g.fillRect(keepW + histW + px, yHi, 1, Math.max(1, yLo - yHi));
        }
      }
      // where the history meets the scope: now
      g.fillStyle = tone.faint;
      g.fillRect(keepW + histW, 0, 1, height);
    }
    function drawBar(now: number, held: number) {
      const f = fitContext(bar);
      if (f) drawMeter(f.g, 0, 0, f.w, f.h, now, held, tone);
    }
    const stop = onFrames(frame, () => 33);
    return () => {
      stop();
      theme();
      sizes.disconnect();
    };
  });

  // the trigger dragged on its line, from the history, the scope or the meter
  function dragFrom(e: PointerEvent) {
    if (compact || trigger === null || !box) return;
    const move = (ev: PointerEvent) => {
      const r = box!.getBoundingClientRect();
      const u = Math.abs(ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
      trigger = Math.round(clamp(dbAt(u), range[0], range[1]));
    };
    move(e);
    follow(e, { move });
  }
  function nudge(e: KeyboardEvent) {
    if (trigger === null) return;
    const step = e.shiftKey ? 6 : 1;
    const to = { ArrowUp: trigger + step, ArrowRight: trigger + step, ArrowDown: trigger - step, ArrowLeft: trigger - step, Home: range[0], End: range[1] }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    trigger = clamp(to, range[0], range[1]);
  }
</script>

<div class="flow" class:compact role="group" aria-label={label}>
  <div class="field" bind:this={box}>
    <canvas class="pic" bind:this={pic} aria-hidden="true"></canvas>
    {#if seconds > 0 && histW > 0}
      <!-- what is about to be let go: the oldest quarter, shaded amber -->
      <span class="old" style:left="{keepW}px" style:width="{x(seconds * 0.75) - keepW}px" aria-hidden="true"></span>
      {#if writing !== undefined}<span class="writing" style:left="{x(writing)}px" style:right="0" aria-hidden="true"></span>{/if}
    {/if}
    {#each kept as k, i (k.key)}
      <button
        type="button"
        class="span kept-cell {k.tone}"
        class:chosen={k.chosen}
        style:left="{i * cellW}px"
        style:width="{Math.max(3, cellW - 2)}px"
        tabindex={compact ? -1 : 0}
        aria-label={sliceSaid(k)}
        title={k.tone === 'limbo' ? sliceSaid(k) : k.name}
        onclick={() => onchoose?.(k.key)}
      >
        {#if k.label && cellW > 14}<b>{k.label}</b>{/if}
      </button>
    {/each}
    {#if !compact && keepW > 40}<span class="keep-word" style:width="{keepW}px" aria-hidden="true">{words.kept ?? 'kept'}</span>{/if}
    {#if paused && histW > 0}<span class="held-word" style:left="{keepW}px" style:width="{histW}px" aria-hidden="true">{words.held ?? 'held'}</span>{/if}
    {#each placed as p (p.s.key)}
      <button
        type="button"
        class="span {p.s.tone ?? 'held'}"
        class:drop={p.s.keep === false}
        class:chosen={p.s.chosen}
        class:open={p.s.open}
        style:left="{p.left}px"
        style:width="{p.width}px"
        tabindex={compact ? -1 : 0}
        aria-label={sliceSaid(p.s)}
        title={p.s.name}
        onclick={() => onchoose?.(p.s.key)}
      >
        {#if p.s.label && p.width > 14}<b>{p.s.label}</b>{/if}
      </button>
    {/each}
    {#each ticks as tk (tk.t)}<span class="tick" style:left="{tk.at}px" aria-hidden="true">−{ageWord(tk.t)}</span>{/each}
    {#if !compact}<span class="now-word" style:left="{keepW + histW}px" aria-hidden="true">{words.now ?? 'now'}</span>{/if}
    {#if trigger !== null}
      <!-- svelte-ignore a11y_no_static_element_interactions (the line is the slider's pointer reach; the slider is the handle) -->
      <div class="line up" style:top="{mid - trigY}px" onpointerdown={dragFrom}></div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="line down" style:top="{mid + trigY}px" onpointerdown={dragFrom}></div>
    {/if}
  </div>
  <div class="meter">
    <canvas class="bar" bind:this={bar} aria-hidden="true"></canvas>
    {#if trigger !== null}
      <span class="line up" style:top="{mid - trigY}px" aria-hidden="true"></span>
      <span class="line down" style:top="{mid + trigY}px" aria-hidden="true"></span>
      {#if !compact}
        <div
          class="handle"
          style:top="{mid - trigY}px"
          role="slider"
          tabindex="0"
          aria-label={words.trigger ?? 'Trigger line'}
          aria-valuemin={range[0]}
          aria-valuemax={range[1]}
          aria-valuenow={trigger}
          aria-valuetext="{trigger} dBFS"
          title="{words.trigger ?? 'Trigger line'}: {trigger} dBFS"
          onpointerdown={dragFrom}
          onkeydown={nudge}
        ></div>
      {/if}
    {/if}
    {#if !compact}
      <output class="db" class:hot={readout >= ZONES.hot} title={words.loudest ?? 'The loudest in the last second and a half, after the gain'}>{dbWord(readout)}</output>
      <button type="button" class="clip" class:on={clip !== null} disabled={clip === null} onclick={() => (clip = null)} aria-label={clipSaid(clip)} title={clipWhy(clip)}>
        {clip === 'gain' ? (words.over ?? 'Over') : (words.clip ?? 'Clip')}
      </button>
    {/if}
  </div>
</div>

<style>
  .flow {
    position: relative;
    display: flex;
    width: 100%;
    height: 100%;
    min-height: 0;
    background: var(--cell-ui-field);
    overflow: hidden;
  }
  .field {
    position: relative;
    flex: 1;
    min-width: 0;
    overflow: hidden;
  }
  .pic,
  .bar {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .old {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    background: linear-gradient(to right, color-mix(in srgb, var(--cell-ui-look) 22%, transparent), transparent);
    pointer-events: none;
  }
  .writing {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--cell-ui-danger) 12%, transparent);
    border-left: 2px solid var(--cell-ui-danger);
    pointer-events: none;
  }
  .span {
    position: absolute;
    top: 0;
    bottom: 0;
    min-height: 0;
    min-width: 0;
    padding: 0;
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    overflow: hidden;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: 0;
    background: color-mix(in srgb, var(--cell-ui-text) 5%, transparent);
    color: var(--cell-ui-soft);
    font: 600 0.68rem var(--cell-ui-mono);
  }
  .span b {
    padding: 0.05rem 0.2rem;
  }
  .span.open {
    border-right-style: dashed;
  }
  .span.soon {
    border-color: var(--cell-ui-look);
    color: var(--cell-ui-look);
    background: color-mix(in srgb, var(--cell-ui-look) 12%, transparent);
  }
  .span.gone {
    border-color: var(--cell-ui-line);
    background: transparent;
  }
  .span.kept {
    border-color: var(--cell-ui-text);
    color: var(--cell-ui-text);
    background: var(--cell-ui-accent-soft);
  }
  .span.chosen {
    border-width: 2px;
    color: var(--cell-ui-text);
  }
  /* a slice to be dropped: dashed and see-through; near the edge striped amber and beating, so it is seen going */
  .span.drop {
    border-style: dashed;
    background: transparent;
  }
  .span.drop.soon {
    background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--cell-ui-look) 22%, transparent) 0 5px, transparent 5px 10px);
    animation: going 1s ease-in-out infinite alternate;
  }
  .span.limbo {
    border: 2px dashed var(--cell-ui-danger);
    color: var(--cell-ui-danger);
    background: color-mix(in srgb, var(--cell-ui-danger) 12%, transparent);
    animation: going 0.8s ease-in-out infinite alternate;
  }
  .kept-cell {
    top: 1.1rem;
  }
  @keyframes going {
    to {
      opacity: 0.45;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .span.drop.soon,
    .span.limbo {
      animation: none;
    }
  }
  .keep-word,
  .held-word {
    position: absolute;
    top: 0.15rem;
    text-align: center;
    font: 600 0.6rem var(--cell-ui-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--cell-ui-faint);
    pointer-events: none;
  }
  .keep-word {
    left: 0;
  }
  .held-word {
    top: 50%;
    transform: translateY(-50%);
    font-size: 0.8rem;
    color: var(--cell-ui-cool);
  }
  .tick,
  .now-word {
    position: absolute;
    bottom: 0.1rem;
    transform: translateX(-50%);
    font: 0.66rem var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    pointer-events: none;
    white-space: nowrap;
  }
  .now-word {
    transform: translateX(-100%);
    padding-right: 0.25rem;
  }
  .line {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px dashed var(--cell-ui-look);
  }
  .field .line {
    cursor: ns-resize;
  }
  /* a wider reach for a finger than the line it moves */
  .field .line::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: -7px;
    height: 14px;
  }
  .meter {
    position: relative;
    flex: none;
    width: 2.6rem;
    border-left: 1px solid var(--cell-ui-line);
  }
  .compact .meter {
    width: 0.6rem;
  }
  .handle {
    position: absolute;
    left: -6px;
    right: 0;
    height: 12px;
    margin-top: -6px;
    cursor: ns-resize;
    background: linear-gradient(var(--cell-ui-look), var(--cell-ui-look)) center / 100% 2px no-repeat;
  }
  .handle::before {
    content: '';
    position: absolute;
    left: 0;
    top: 1px;
    border: 5px solid transparent;
    border-left-color: var(--cell-ui-look);
  }
  .handle:focus-visible {
    outline: 2px solid var(--cell-ui-look);
  }
  .db {
    position: absolute;
    top: 0.15rem;
    left: 0;
    right: 0;
    text-align: center;
    font: 600 0.66rem var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    color: var(--cell-ui-text);
    text-shadow: 0 0 3px var(--cell-ui-field);
    pointer-events: none;
  }
  .db.hot {
    color: var(--cell-ui-danger);
  }
  .clip {
    position: absolute;
    bottom: 0.15rem;
    left: 0.15rem;
    right: 0.15rem;
    min-height: 0;
    height: 1.2rem;
    padding: 0;
    font: 700 0.6rem var(--cell-ui-mono);
    letter-spacing: 0.05em;
    border-color: var(--cell-ui-line);
    background: var(--cell-ui-field);
    color: var(--cell-ui-faint);
  }
  .clip.on {
    background: var(--cell-ui-danger);
    border-color: var(--cell-ui-danger);
    color: var(--cell-ui-field);
  }
  .clip:disabled {
    opacity: 1;
  }
</style>
