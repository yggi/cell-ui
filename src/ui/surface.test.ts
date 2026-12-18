// The surface's core (decision 011): fingers, slides, velocity and keys, on a fake of regions 10 px wide side by side.
import { describe, expect, it } from 'vitest';
import { FINGERS, KEYED, SOFTEST, Touches, velocityAt, type Struck, type Strike } from './surface.svelte';

/** A surface of regions, each 10 px wide and 100 tall from x = 0, note 60 the first; `along` 'x' on each where asked. */
function surface(notes = [60, 61, 62, 63], { along = 'y', throws = false } = {}) {
  const regions = notes.map((note, i) => ({
    dataset: { note: String(note), along },
    getBoundingClientRect: () => ({ left: i * 10, top: 0, width: 10, height: 100 }),
    closest() {
      return this;
    },
  }));
  const captured: number[] = [];
  const el = {
    ownerDocument: { elementFromPoint: (x: number, y: number) => (y >= 0 && y <= 100 ? (regions[Math.floor(x / 10)] ?? null) : null) },
    contains: (r: unknown) => regions.includes(r as (typeof regions)[number]),
    setPointerCapture(id: number) {
      if (throws) throw new Error('InvalidPointerId');
      captured.push(id);
    },
  };
  return { el, captured };
}

function played(strike: Strike = 'along') {
  const said: string[] = [];
  const t = new Touches(
    () => (e: Struck) => void said.push(e.on ? `on ${e.note} v${e.velocity}` : `off ${e.note}`),
    () => strike,
  );
  return { t, said };
}

const ev = (el: object, type: string, pointerId: number, x: number, y = 100, button = 0) =>
  ({ type, pointerId, clientX: x, clientY: y, button, currentTarget: el, preventDefault() {} }) as unknown as PointerEvent;
const key = (type: string, k = ' ', repeat = false) => ({ type, key: k, repeat, preventDefault() {} }) as unknown as KeyboardEvent;

describe('a surface played by hand (decision 011)', () => {
  it('strikes louder further along a region', () => {
    expect(velocityAt(0, 100)).toBe(SOFTEST);
    expect(velocityAt(100, 100)).toBe(127);
    expect(velocityAt(200, 100)).toBe(127);
    expect(velocityAt(Number.NaN, 100)).toBe(127);
  });

  it('holds a note a finger each and lets each go as its finger lifts', () => {
    const { el, captured } = surface();
    const { t, said } = played();
    t.pointer(ev(el, 'pointerdown', 1, 5, 0));
    t.pointer(ev(el, 'pointerdown', 2, 25, 50));
    expect(t.notes).toEqual(new Set([60, 62]));
    expect(captured).toEqual([1, 2]);
    t.pointer(ev(el, 'pointerup', 2, 25));
    t.pointer(ev(el, 'pointercancel', 1, 5));
    expect(said).toEqual([`on 60 v${SOFTEST}`, 'on 62 v80', 'off 62', 'off 60']);
  });

  it('slides from region to region, and plays again back on one after none', () => {
    const { el } = surface();
    const { t, said } = played(90);
    t.pointer(ev(el, 'pointerdown', 1, 5));
    t.pointer(ev(el, 'pointermove', 1, 7));
    t.pointer(ev(el, 'pointermove', 1, 15));
    t.pointer(ev(el, 'pointermove', 1, 15, 300));
    t.pointer(ev(el, 'pointermove', 1, 15));
    t.pointer(ev(el, 'pointerup', 1, 15));
    expect(said).toEqual(['on 60 v90', 'off 60', 'on 61 v90', 'off 61', 'on 61 v90', 'off 61']);
  });

  it('a finger down between regions plays once it slides onto one', () => {
    const { el } = surface();
    const { t, said } = played(90);
    t.pointer(ev(el, 'pointerdown', 1, 5, 300));
    t.pointer(ev(el, 'pointermove', 1, 5));
    expect(said).toEqual(['on 60 v90']);
  });

  it('sounds a region under two fingers until the last lifts', () => {
    const { el } = surface();
    const { t, said } = played(100);
    t.pointer(ev(el, 'pointerdown', 1, 5));
    t.pointer(ev(el, 'pointerdown', 2, 5));
    t.pointer(ev(el, 'pointerup', 1, 5));
    expect(t.holds(60)).toBe(true);
    t.pointer(ev(el, 'pointerup', 2, 5));
    expect(said).toEqual(['on 60 v100', 'on 60 v100', 'off 60']);
  });

  it('measures along x where a region says so', () => {
    const { el } = surface([60], { along: 'x' });
    const { t, said } = played();
    t.pointer(ev(el, 'pointerdown', 1, 5, 0));
    expect(said).toEqual(['on 60 v80']);
  });

  it('ignores a mouse’s other buttons, fingers past the most, a stray pointer, and plays on when capture throws', () => {
    const { el } = surface(
      Array.from({ length: 20 }, (_, i) => 40 + i),
      { throws: true },
    );
    const { t, said } = played(100);
    t.pointer(ev(el, 'pointerdown', 99, 5, 100, 2));
    t.pointer(ev(el, 'pointermove', 98, 5));
    expect(said).toEqual([]);
    for (let i = 0; i <= FINGERS; i++) t.pointer(ev(el, 'pointerdown', i + 1, i * 10 + 5));
    expect(t.notes.size).toBe(FINGERS);
  });

  it('strikes a focused region by Space or Enter, once while held, and lets it go on the key’s release or its blur', () => {
    const { t, said } = played();
    expect(t.key(key('keydown', 'a'), 60)).toBe(false);
    t.key(key('keydown'), 60);
    t.key(key('keydown', ' ', true), 60);
    t.key(key('keyup'), 60);
    t.key(key('keydown', 'Enter'), 62);
    t.blur(62);
    expect(said).toEqual([`on 60 v${KEYED}`, 'off 60', `on 62 v${KEYED}`, 'off 62']);
  });

  it('lets every note go at once, and says nothing without a handler', () => {
    const { el } = surface();
    const { t, said } = played(100);
    t.pointer(ev(el, 'pointerdown', 1, 5));
    t.key(key('keydown'), 63);
    t.letGo();
    expect(said).toEqual(['on 60 v100', 'on 63 v100', 'off 60', 'off 63']);
    expect(t.notes.size).toBe(0);
    const mute = new Touches(() => undefined);
    mute.pointer(ev(el, 'pointerdown', 1, 5));
    expect(mute.notes.size).toBe(0);
  });
});
