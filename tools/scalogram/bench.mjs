// The scalogram's bound (yggi/cell-ui#9) in headless Chromium: a 30 s take at 48 kHz, 20 Hz to 20 kHz, analysed in
// the worker in under 4 s, its time to ready read off the demo's "Scalogram" section beside the spectrogram's of the
// same take, each computed alone, once the page's other views are ready. Three loads, each a fresh worker. By hand, not in verify (about 20 s):
//   node tools/scalogram/bench.mjs   (starts Vite on a free port, and stops it; SHOTS=<dir> also shoots both grids)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
let failed = false;
try {
  for (let run = 1; run <= 3; run++) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
    await page.goto(`http://localhost:${port}/`);
    const section = page.locator('section', { has: page.getByRole('heading', { name: /^Scalogram/ }) });
    await section.scrollIntoViewIfNeeded();
    // The worker is the page's one: wait until the other views' spectrograms are ready, so the sweep's are timed alone.
    await page.waitForFunction(() => ![...document.querySelectorAll('[role=status]')].some((e) => e.textContent?.startsWith('Analysing')), null, { timeout: 60000 });
    await section.getByRole('button', { name: 'A 30 s sweep' }).click();
    const cost = section.locator('[data-cwt][data-stft]');
    await cost.waitFor({ timeout: 60000 });
    const cwt = Number(await cost.getAttribute('data-cwt'));
    const stft = Number(await cost.getAttribute('data-stft'));
    const ok = cwt < 4000;
    failed ||= !ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} run ${run}: the scalogram ready in ${cwt} ms (under 4000), the spectrogram in ${stft} ms`);
    if (process.env.SHOTS && run === 1) {
      await page.waitForTimeout(300);
      await section.locator('[data-shot="scalogram-stft"]').screenshot({ path: join(process.env.SHOTS, 'scalogram-stft.png') });
      await section.locator('[data-shot="scalogram"]').screenshot({ path: join(process.env.SHOTS, 'scalogram.png') });
    }
    await page.close();
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (failed) process.exit(1);
