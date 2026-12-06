// The figures' bound (yggi/cell-ui#8): a 400 × 400 harmonograph under 1.5 ms a frame with bloom at DPR 2, in headless
// Chromium on the demo, for each bloom and each glowing look; what `auto` settles on; a still 3:2 dark 10 τ after
// silence. By hand, not in verify (about 40 s): node tools/figures/bench.mjs (SHOTS=<dir> also shoots the figures)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BOUND = 1.5;
const failures = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failures.push(what));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`http://localhost:${port}/`);
  const section = page.locator('section', { has: page.getByRole('heading', { name: /^Harmonograph and Lissajous/ }) });
  await section.scrollIntoViewIfNeeded();
  const figure = section.locator('[data-shot="harmonograph"]');
  await figure.locator('canvas').first().waitFor();
  const size = await figure.locator('.cell-ui-plot').evaluate((el) => [el.clientWidth, el.clientHeight, devicePixelRatio]);
  console.log(`the harmonograph: ${size[0]} × ${size[1]} CSS px at DPR ${size[2]}`);
  const select = (label, value) => section.getByLabel(label).selectOption(value);

  // Every frame's drawing time over 3 s, as the Plot reports it (`onframe`): the mean, and the 95th percentile.
  const measure = async () => {
    await page.evaluate(() => (window.cellUiFrames = { harmonograph: [] }));
    await page.waitForTimeout(3000);
    const frames = await page.evaluate(() => window.cellUiFrames.harmonograph.slice());
    const sorted = [...frames].sort((x, y) => x - y);
    return { mean: frames.reduce((x, y) => x + y, 0) / frames.length, p95: sorted[Math.floor(sorted.length * 0.95)], n: frames.length };
  };

  for (const look of ['amber', 'phosphor', 'p7']) {
    await select('Look', look);
    for (const bloom of ['stroke', 'css']) {
      await select('Bloom', bloom);
      await page.waitForTimeout(1500);
      const m = await measure();
      check(m.mean < BOUND, `${look}, ${bloom} bloom: ${m.mean.toFixed(3)} ms a frame on average over ${m.n} frames (under ${BOUND}), 95th percentile ${m.p95.toFixed(3)}`);
      if (process.env.SHOTS && bloom === 'css') await figure.screenshot({ path: join(process.env.SHOTS, `harmonograph-${look}.png`) });
    }
  }
  await select('Look', 'amber');
  await select('Bloom', 'auto');
  await page.waitForTimeout(3000);
  const chose = await figure.locator('.cell-ui-plot').getAttribute('data-bloom');
  console.log(`auto settled on ${chose}`);
  if (process.env.SHOTS) await section.locator('[data-shot="lissajous"]').screenshot({ path: join(process.env.SHOTS, 'lissajous.png') });
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (failures.length) {
  console.log(`${failures.length} failed`);
  process.exit(1);
}
