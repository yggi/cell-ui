<!--
  Notes through a surface (#63): one time axis cut by a surface at the time heard. On the in side, what is coming falls
  onto it (a score to play, the chords into a processor); on the out side, what left it falls on out (what was played,
  what a processor made). Either side may be left out, and the in side may be carried through, faint, under the out
  side, so what was played is read against what was asked (a learner's piano). Both sides are rolls on placed rows
  (decision 018), in on the surface's in places and out on its out places, the same keyboard or two (a processor's
  chords in on two octaves, its arpeggios out on four). The surface is the app's (`surface`: a processor's face with its
  parameters, pads), or `Keys` by default: played where `onnote` is given, a readout otherwise, lit by what sounds on
  either side at the time heard. Time falls (`down`: in above, out below) or runs across (`across`: out, surface, in,
  left to right).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { NoteEvent } from '../dsp/notes';
  import type { RollMarks } from '../dsp/plot';
  import { EDGE } from '../dsp/roll';
  import type { Struck } from '../ui/surface';
  import Keys from './Keys.svelte';
  import { noteName, type KeyPlace } from './keys/place';
  import Roll from './Roll.svelte';
  import { outSide, sidesOf, soundingAt, type ThroughSides } from './through';

  interface Props {
    /** What is coming, s on the same clock as `now`: falls onto the surface. */
    incoming?: readonly NoteEvent[] | undefined;
    /** What left, s: falls on out of the surface. */
    outgoing?: readonly NoteEvent[] | undefined;
    /** The time heard, s: where the surface stands. */
    now: number;
    /** How far ahead the in side shows, and how far behind the out side, s. */
    ahead?: number | undefined;
    behind?: number | undefined;
    /** Which sides are drawn: in, out, or both; by default those given notes. */
    sides?: ThroughSides | undefined;
    /** The in side carried on through the surface, faint, under the out side: what was asked, under what was played. */
    carry?: boolean | undefined;
    /** The surface's places for what comes in (`keysAcross` falling, `keysDown` across), and for what goes out: the same by default. */
    places: readonly KeyPlace[];
    outPlaces?: readonly KeyPlace[] | undefined;
    /** How each side's notes are drawn (the roll's marks: shapes by group, outlines, spans); edges at `EDGE` by default. */
    inMarks?: RollMarks | undefined;
    outMarks?: RollMarks | undefined;
    /** `down`: in above the surface, out below; `across`: out, surface, in, left to right. */
    direction?: 'down' | 'across' | undefined;
    /** The surface: the app's (a processor's face, pads), or the keys by default. */
    surface?: Snippet | undefined;
    /** The surface's room along the time axis, as CSS takes it. */
    surfaceSize?: string | undefined;
    /** A key struck or let go: the keys played; without it they only read out. */
    onnote?: ((e: Struck) => void) | undefined;
    name?: ((note: number) => string) | undefined;
    colour?: 'pitch' | 'beam' | 'group' | undefined;
    look?: string | undefined;
    label?: string | undefined;
    /** The time sides' labels: `none` for sides counted in steps, or whose time the app shows itself. */
    ticks?: 'none' | undefined;
  }

  let {
    incoming = [],
    outgoing = [],
    now,
    ahead = 2,
    behind = 2,
    sides,
    carry = false,
    places,
    outPlaces,
    inMarks,
    outMarks,
    direction = 'down',
    surface,
    surfaceSize = '96px',
    onnote,
    name = noteName,
    colour = 'pitch',
    look = 'flat',
    label = 'Notes through',
    ticks,
  }: Props = $props();

  const shownSides = $derived(sidesOf(incoming, outgoing, carry, sides));
  const showIn = $derived(shownSides !== 'out');
  const showOut = $derived(shownSides !== 'in');
  const out = $derived(outPlaces ?? places);
  const falling = $derived(direction === 'down');
  // the out side: what left, and what was asked carried under it, faint
  const outNotes = $derived(outSide(incoming, outgoing, carry));
  const marksIn = $derived<RollMarks>({ edges: EDGE, ...inMarks });
  const marksOut = $derived<RollMarks>({ edges: EDGE, ghosts: 0.3, ...outMarks });
  // the keys lit at the time heard: those coming to be read, those leaving as sounding
  const toPlay = $derived(soundingAt(incoming, now));
  const sounding = $derived(soundingAt(outgoing, now));
  const twoKeyboards = $derived(outPlaces !== undefined && outPlaces !== places);
  const keysDirection = $derived(falling ? 'across' : 'down');
</script>

<div class="cell-ui-through" class:across={!falling} style:--surface={surfaceSize}>
  {#if showIn}
    <div class="side in">
      <Roll
        notes={incoming}
        direction={falling ? 'down' : 'across'}
        {places}
        view={[now, now + ahead]}
        marks={marksIn}
        keys={false}
        {colour}
        {look}
        {ticks}
        label="{label}: coming in"
      />
    </div>
  {/if}
  <div class="surface">
    {#if surface}
      {@render surface()}
    {:else if twoKeyboards && showIn && showOut}
      <div class="keys"><Keys keys={places} direction={keysDirection} shown={toPlay} {onnote} {name} label="{label}: the keys in" /></div>
      <div class="keys"><Keys keys={out} direction={keysDirection} {sounding} {name} label="{label}: the keys out" /></div>
    {:else}
      <div class="keys"><Keys keys={showIn ? places : out} direction={keysDirection} shown={toPlay} {sounding} {onnote} {name} label="{label}: its keys" /></div>
    {/if}
  </div>
  {#if showOut}
    <div class="side out">
      <Roll
        notes={outNotes}
        direction={falling ? 'down' : 'across'}
        places={out}
        view={[now - behind, now]}
        marks={marksOut}
        keys={false}
        {colour}
        {look}
        {ticks}
        label="{label}: gone out"
      />
    </div>
  {/if}
</div>

<style>
  .cell-ui-through {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  /* across: out on the left, the surface, in on the right, so what comes in runs leftward onto it */
  .across {
    flex-direction: row-reverse;
  }
  .side {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
  }
  .surface {
    flex: 0 0 var(--surface);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .across .surface {
    flex-direction: row;
  }
  .keys {
    flex: 1;
    display: flex;
    min-width: 0;
    min-height: 0;
  }
</style>
