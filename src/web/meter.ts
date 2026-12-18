// Lifted from yggi/cell-universe src/ui/meter.ts @ ade2198.
// A level meter drawn on a canvas (cell-universe decision 093, here decision 014), shared by the live widgets so a
// level reads alike wherever it is: blue while silent, green while good, amber to look, red near full scale
// (`dsp/levels.ts`'s zones), lit from the middle out (mirrored) or from the foot up, a peak held as a line. Its colours
// are the ui layer's tokens, read from the element it sits in once a mount and again when the theme changes
// (`onThemeChange`), never a frame.
import { ZONES, reach } from '../dsp/levels';
import { fitCanvas } from './canvas';

export type Tones = Record<'text' | 'soft' | 'faint' | 'line' | 'cool' | 'ok' | 'look' | 'danger', string>;

/** The tokens' colours as an element sees them now. */
export function tonesOf(el: Element): Tones {
  const cs = getComputedStyle(el);
  const t = (n: string) => cs.getPropertyValue(`--cell-ui-${n}`).trim() || '#888';
  return { text: t('text'), soft: t('soft'), faint: t('faint'), line: t('line'), cool: t('cool'), ok: t('ok'), look: t('look'), danger: t('danger') };
}

/** The zones as gradient stops from the floor (0) to full scale (1). */
export function zoneStops(tone: Tones): [number, string][] {
  const e = 0.02;
  return [
    [0, tone.cool],
    [reach(ZONES.silent), tone.cool],
    [reach(ZONES.silent) + e, tone.ok],
    [reach(ZONES.look), tone.ok],
    [reach(ZONES.look) + e, tone.look],
    [reach(ZONES.hot), tone.look],
    [reach(ZONES.hot) + e, tone.danger],
    [1, tone.danger],
  ];
}

/** A canvas sized to its box (`fitCanvas`), cleared, its context scaled to CSS pixels; none while it has no size. */
export function fitContext(c: HTMLCanvasElement | undefined): { g: CanvasRenderingContext2D; w: number; h: number } | undefined {
  if (!c || !c.clientWidth || !c.clientHeight) return;
  const { dpr } = fitCanvas(c);
  const g = c.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, c.clientWidth, c.clientHeight);
  return { g, w: c.clientWidth, h: c.clientHeight };
}

/** A meter in the box: its scale dim, the level (dBFS) lit over it, the peak held a line; mirrored about the middle or from the foot. */
export function drawMeter(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, db: number, held: number, tone: Tones, mirrored = true): void {
  const stops = zoneStops(tone);
  const m = mirrored ? y + h / 2 : y + h;
  const span = mirrored ? h / 2 : h;
  const fill = (to: number) => {
    const gr = g.createLinearGradient(0, m, 0, to);
    for (const [at, col] of stops) gr.addColorStop(Math.min(1, at), col);
    return gr;
  };
  const up = fill(m - span);
  const down = fill(m + span);
  g.globalAlpha = 0.14;
  g.fillStyle = up;
  g.fillRect(x, m - span, w, span);
  if (mirrored) ((g.fillStyle = down), g.fillRect(x, m, w, span));
  g.globalAlpha = 1;
  const u = reach(db) * span;
  g.fillStyle = up;
  g.fillRect(x, m - u, w, u);
  if (mirrored) ((g.fillStyle = down), g.fillRect(x, m, w, u));
  const p = reach(held) * span;
  if (p > 0) {
    g.fillStyle = tone.text;
    g.fillRect(x, m - p - 1, w, 2);
    if (mirrored) g.fillRect(x, m + p - 1, w, 2);
  }
}
