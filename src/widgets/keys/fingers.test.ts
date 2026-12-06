import { describe, expect, it } from 'vitest';
import { Fingers, SOFTEST, velocityAt, type Touch } from './fingers';

/** Fingers that say what they were asked. */
function made() {
  const asked: string[] = [];
  const f = new Fingers({ press: (n, v) => void asked.push(`press ${n} v${v}`), release: (n) => void asked.push(`release ${n}`) });
  return { f, asked };
}

/** A pointer event as the browser sends one, with a key that records what was captured (or throws, as a vanished pointer does). */
function touch(pointerId: number, { pointerType = 'touch', button = 0, throws = false } = {}) {
  const captured: number[] = [];
  const e: Touch & { prevented: boolean } = {
    pointerId,
    pointerType,
    button,
    prevented: false,
    currentTarget: {
      setPointerCapture: (id: number) => {
        if (throws) throw new Error('InvalidPointerId');
        captured.push(id);
      },
    } as unknown as EventTarget,
    preventDefault() {
      this.prevented = true;
    },
  };
  return { e, captured };
}

describe('the fingers on the keys (lifted from Cell studio)', () => {
  it('holds a note a finger each, so a phone plays a chord, and lets each go as its finger lifts', () => {
    const { f, asked } = made();
    f.down(touch(1).e, 60, 100);
    f.down(touch(2).e, 64, 90);
    f.down(touch(3).e, 67, 80);
    expect(f.notes).toEqual(new Set([60, 64, 67]));
    f.up({ pointerId: 2 });
    f.up({ pointerId: 1 });
    f.up({ pointerId: 3 });
    expect(asked).toEqual(['press 60 v100', 'press 64 v90', 'press 67 v80', 'release 64', 'release 60', 'release 67']);
  });

  it('captures the pointer, so a finger sliding off keeps its key, and carries on when capture throws', () => {
    const { f, asked } = made();
    const a = touch(1);
    f.down(a.e, 60, 100);
    expect(a.captured).toEqual([1]);
    expect(a.e.prevented).toBe(true);
    f.down(touch(2, { throws: true }).e, 62, 100);
    f.up({ pointerId: 2 });
    expect(asked).toEqual(['press 60 v100', 'press 62 v100', 'release 62']);
  });

  it('strikes a key again under a second finger, and lets it go when the last lifts', () => {
    const { f, asked } = made();
    f.down(touch(1).e, 60, 100);
    f.down(touch(2).e, 60, 70);
    f.up({ pointerId: 1 });
    expect(asked).toEqual(['press 60 v100', 'press 60 v70']);
    f.up({ pointerId: 2 });
    expect(asked.at(-1)).toBe('release 60');
  });

  it('ignores a mouse’s other buttons, a pointer up never down, and a second down of one pointer', () => {
    const { f, asked } = made();
    f.down(touch(1, { pointerType: 'mouse', button: 2 }).e, 60, 100);
    f.up({ pointerId: 9 });
    f.down(touch(3).e, 62, 100);
    f.down(touch(3).e, 64, 100);
    expect(asked).toEqual(['press 62 v100']);
  });

  it('holds a focused key with Enter or Space, a repeat ignored, and lets go on key up', () => {
    const { f, asked } = made();
    const key = (k: string, repeat = false) => ({ key: k, repeat, preventDefault() {} });
    expect(f.keyDown(key('a'), 60, 100)).toBe(false);
    expect(f.keyDown(key('Enter'), 60, 100)).toBe(true);
    f.keyDown(key('Enter', true), 60, 100);
    f.keyUp(60);
    f.keyDown(key(' '), 62, 100);
    f.releaseAll();
    expect(asked).toEqual(['press 60 v100', 'release 60', 'press 62 v100', 'release 62']);
  });

  it('lets every note go at once (the window lost focus)', () => {
    const { f, asked } = made();
    f.down(touch(1).e, 60, 100);
    f.down(touch(2).e, 60, 100);
    f.down(touch(3).e, 67, 100);
    f.releaseAll();
    expect(asked.filter((a) => a.startsWith('release')).sort()).toEqual(['release 60', 'release 67']);
    expect(f.notes.size).toBe(0);
  });

  it('plays louder further along a key, softest at its base, and its edge outside it', () => {
    expect(velocityAt(0, 100)).toBe(SOFTEST);
    expect(velocityAt(100, 100)).toBe(127);
    expect(velocityAt(50, 100)).toBe(Math.round(SOFTEST + (127 - SOFTEST) / 2));
    expect(velocityAt(-10, 100)).toBe(SOFTEST);
    expect(velocityAt(500, 100)).toBe(127);
    expect(velocityAt(10, 0)).toBe(127);
  });
});
