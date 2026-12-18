// A pointer followed (decision 010), without a DOM: a follow is listeners on its element, the end told once.
import { describe, expect, it } from 'vitest';
import { COARSE, STEP, stepValue } from './keys';
import { follow } from './pointer';

const event = (type: string, pointerId: number) => Object.assign(new Event(type), { pointerId }) as PointerEvent;
const pressOn = (el: EventTarget, pointerId: number) => {
  const down = event('pointerdown', pointerId);
  Object.defineProperty(down, 'currentTarget', { value: el });
  return down;
};

describe('follow', () => {
  it('follows its own pointer until it lifts, is cancelled or its capture is lost, ending once, and no other', () => {
    for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      const el = new EventTarget();
      const seen: string[] = [];
      follow(pressOn(el, 7), { move: () => seen.push('move'), end: (ev) => seen.push(`end ${ev.type}`) });
      el.dispatchEvent(event('pointermove', 7));
      el.dispatchEvent(event('pointermove', 8));
      el.dispatchEvent(event('pointerup', 8));
      el.dispatchEvent(event(ending, 7));
      el.dispatchEvent(event('pointerup', 7));
      el.dispatchEvent(event('pointermove', 7));
      expect(seen, ending).toEqual(['move', `end ${ending}`]);
    }
  });

  it('captures its pointer where the element can, and still ends where capture throws', () => {
    const el = Object.assign(new EventTarget(), {
      captured: 0,
      setPointerCapture(id: number) {
        if (id === 2) throw new Error('gone');
        this.captured = id;
      },
    });
    let ended = 0;
    for (const id of [1, 2]) {
      follow(pressOn(el, id), { end: () => ended++ });
      el.dispatchEvent(event('pointerup', id));
    }
    expect([el.captured, ended]).toEqual([1, 2]);
  });

  it('stops when told, telling no end', () => {
    const el = new EventTarget();
    const seen: string[] = [];
    const stop = follow(pressOn(el, 3), { move: () => seen.push('move'), end: () => seen.push('end') });
    stop();
    el.dispatchEvent(event('pointermove', 3));
    el.dispatchEvent(event('pointerup', 3));
    expect(seen).toEqual([]);
  });
});

describe('stepValue', () => {
  it('moves a step by the arrows, a coarse one by the page keys, to the ends by Home and End, within 0 … 1', () => {
    expect(stepValue('ArrowUp', 0.5)).toBeCloseTo(0.5 + STEP);
    expect(stepValue('ArrowLeft', 0.5)).toBeCloseTo(0.5 - STEP);
    expect(stepValue('PageUp', 0.5)).toBeCloseTo(0.5 + COARSE);
    expect(stepValue('PageDown', 0.05)).toBe(0);
    expect(stepValue('ArrowRight', 1)).toBe(1);
    expect([stepValue('Home', 0.4), stepValue('End', 0.4)]).toEqual([0, 1]);
    expect(stepValue('a', 0.4)).toBeUndefined();
  });

  it('reaches every one of MIDI’s values above 0, one arrow at a time', () => {
    const seen = new Set<number>();
    for (let v = 0, i = 0; i < 127; i++) seen.add(Math.round((v = stepValue('ArrowUp', v)!) * 127));
    expect(seen.size).toBe(127);
    expect([...seen].at(-1)).toBe(127);
  });
});
