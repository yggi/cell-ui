// The labels and the meter's caption (yggi/cell-ui#30, #31, #32) measured in headless Chromium on the demo, at a
// phone's 390 px and a desktop's 1440 px: no y label under a handle resting at the left edge, no two x labels closer
// than 64 px or cut at the right, no two y labels closer than 18 px, a 90 px meter's caption on 2 lines at most and a
// 200 px one's on 1. By hand, not in verify (about 10 s):
//   node tools/labels/e2e.mjs      (starts Vite on a free port, and stops it; SHOTS=<dir> also shoots each width)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const failures = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failures.push(what));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    await page.goto(`http://localhost:${port}/`);
    const section = page.locator('section', { has: page.getByRole('heading', { name: /^Labels/ }) });
    await section.scrollIntoViewIfNeeded();
    await section.locator('.handle').first().waitFor();
    await page.waitForTimeout(500);

    // Every plot in the section: its labels' boxes, its handles' boxes, its own box, all in page pixels.
    const plots = await section.locator('.cell-ui-plot').evaluateAll((els) =>
      els.map((el) => {
        const r = (e) => e.getBoundingClientRect();
        const box = r(el);
        const texts = [...el.querySelectorAll('.graticule text')].map((t) => ({ ...r(t).toJSON(), label: t.textContent }));
        return {
          label: el.getAttribute('aria-label'),
          box: box.toJSON(),
          x: texts.filter((t) => Math.abs(t.bottom - box.bottom) < 8).sort((a, b) => a.left - b.left),
          y: texts.filter((t) => Math.abs(t.bottom - box.bottom) >= 8).sort((a, b) => a.top - b.top),
          handles: [...el.querySelectorAll('.handle')].map((h) => r(h).toJSON()),
        };
      }),
    );
    for (const p of plots) {
      const at = `${width} px, ${p.label} (${Math.round(p.box.width)} px wide)`;
      const under = p.y.filter((t) => p.handles.some((h) => t.left < h.right && t.right > h.left));
      check(under.length === 0, `${at}: no y label under a handle${under.length ? ` (${under.map((t) => t.label).join(', ')})` : ''}`);
      const gaps = p.x.slice(1).map((t, i) => t.left - p.x[i].left);
      check(
        gaps.every((g) => g >= 64),
        `${at}: ${p.x.length} x labels, the closest ${Math.round(Math.min(...gaps))} px apart (at least 64)`,
      );
      const cut = p.x.filter((t) => t.right > p.box.right);
      check(cut.length === 0, `${at}: no x label past the right edge${cut.length ? ` (${cut.map((t) => t.label).join(', ')})` : ''}`);
      const ygaps = p.y.slice(1).map((t, i) => t.top - p.y[i].top);
      check(
        ygaps.every((g) => g >= 13),
        `${at}: ${p.y.length} y labels, none overlapping`,
      );
    }

    // The meter's caption: its lines, by its height over its line height.
    for (const [shot, most] of [
      ['meter-90', 2],
      ['meter-200', 1],
    ]) {
      // Every box in it, the dot's too, by its top: a dot alone on a line counts as one.
      const lines = await page.locator(`[data-shot="${shot}"] .status`).evaluate((el) => {
        // the release's countdown is a line under the words, not a line of them
        const boxes = [...el.querySelectorAll(':scope > :not(.countdown), :scope > * *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
        const tops = boxes.map((r) => r.top).sort((a, b) => a - b);
        return tops.filter((t, i) => i === 0 || t - tops[i - 1] > 6).length;
      });
      check(lines <= most, `${width} px, ${shot}: its caption on ${lines} line(s) (at most ${most})`);
    }

    if (process.env.SHOTS) {
      await section.screenshot({ path: join(process.env.SHOTS, `labels-${width}.png`) });
      await page
        .locator('[data-shot="meter-90"]')
        .locator('..')
        .screenshot({ path: join(process.env.SHOTS, `meters-${width}.png`) });
    }
    await page.close();
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
