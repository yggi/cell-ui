// A canvas sized to its box at the device's pixel ratio (adapted from yggi/quintenzirkel src/4-ink/glass.js
// `fitCanvas` and `boxMoved` @ 5166260), and the look's tokens resolved once a mount, never a frame (decision 003).

import { TOKENS, lookOf, type Token } from './tokens';

export interface Fitted {
  /** The canvas's size in device pixels. */
  width: number;
  height: number;
  /** Device pixels a CSS pixel. */
  dpr: number;
}

/** Size `canvas` to its CSS box at `dpr` (the device's, at most `maxDpr`); unchanged when it already is. */
export function fitCanvas(canvas: HTMLCanvasElement, maxDpr = 2): Fitted {
  const dpr = Math.min(maxDpr, globalThis.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return { width, height, dpr };
}

/** The tokens as the element computes them, each falling back to the look's own where nothing sets it. */
export function resolveTokens(el: Element, look: string): Record<Token, string> {
  const style = getComputedStyle(el);
  const defaults = lookOf(look).tokens;
  const out = {} as Record<Token, string>;
  for (const t of TOKENS) out[t] = style.getPropertyValue(t).trim() || defaults[t];
  return out;
}

/** Call `then` when the colour scheme or an ancestor's `data-theme` changes; returns how to stop. */
export function onThemeChange(then: () => void): () => void {
  const scheme = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  scheme?.addEventListener('change', then);
  const watch = new MutationObserver(then);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'], subtree: false });
  return () => {
    scheme?.removeEventListener('change', then);
    watch.disconnect();
  };
}
