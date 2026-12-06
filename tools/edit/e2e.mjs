// The edit layers' bounds (yggi/cell-ui#25, decision 005) in headless Chromium, on the demo's "Edit layers" section:
// handles 16 CSS px wide (32 on a coarse pointer), a dragged edge within 1 CSS px of the pointer, no canvas draw of
// either view while dragging, the arrows' steps, a marker placed, dragged past another and deleted, the view still
// panned by a drag off the handles. By hand, not in verify (about 15 s):
//   node tools/edit/e2e.mjs        (starts Vite on a free port, and stops it; SHOTS=<dir> also shoots edit.png)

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
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  await page.goto(`http://localhost:${port}/`);
  const section = page.locator('section', { has: page.getByRole('heading', { name: /^Edit layers/ }) });
  await section.scrollIntoViewIfNeeded();
  const wave = section.locator('.waveform');
  await wave.locator('.handle').first().waitFor();
  // Where the waveform is now: a check or a focus may scroll the page, so it is read again before each pointer step.
  let box = await wave.boundingBox();
  const fresh = async () => (box = await wave.boundingBox());
  const region = async () => (await section.locator('[data-region]').getAttribute('data-region')).split(' ').map(Number);
  const markers = async () => ((await section.locator('[data-markers]').getAttribute('data-markers')) || '').split(' ').filter(Boolean).map(Number);
  const draws = async () => (await section.locator('[data-draws]').getAttribute('data-draws')).split(' ').map(Number);
  const pxOf = (s) => box.x + (s / 20) * box.width;

  // Handles: 16 CSS px to grab.
  const width = await wave
    .locator('.handle')
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);
  check(width >= 16, `a handle is ${width} CSS px wide (at least 16)`);

  // A drag of the start edge, in 20 moves, lands within 1 CSS px, and neither view draws meanwhile.
  // Wait until both views are still: the spectrograph draws as its worker's columns arrive, so first until it has
  // them all, then until no draw for 500 ms (at most 10 s).
  await section.locator('[data-draws][data-ready]').waitFor({ timeout: 30000 });
  for (let last = '', t = 0; t < 20; t++) {
    await page.waitForTimeout(500);
    const now = (await draws()).join();
    if (now === last) break;
    last = now;
  }
  const before = await draws();
  const [from] = await region();
  const target = box.x + box.width * 0.3 + 0.37;
  await page.mouse.move(pxOf(from), box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(target, box.y + box.height / 2, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const [dragged] = await region();
  const off = Math.abs(pxOf(dragged) - target);
  check(off < 1, `the start edge landed ${off.toFixed(3)} CSS px from the pointer (under 1), at ${dragged.toFixed(4)} s`);
  const after = await draws();
  check(after[0] === before[0] && after[1] === before[1], `canvas draws while dragging: waveform ${after[0] - before[0]}, spectrograph ${after[1] - before[1]} (0 each)`);

  // Keys: 1 % of the 20 s view, Shift 10 %, Home to the bound.
  await wave.locator('.handle').first().focus();
  await page.keyboard.press('ArrowRight');
  const [k1] = await region();
  check(Math.abs(k1 - dragged - 0.2) < 1e-3, `ArrowRight moved the edge ${(k1 - dragged).toFixed(4)} s (0.2: 1 % of the view)`);
  await page.keyboard.press('Shift+ArrowLeft');
  const [k2] = await region();
  check(Math.abs(k1 - k2 - 2) < 1e-3, `Shift+ArrowLeft moved it ${(k1 - k2).toFixed(4)} s (2: 10 %)`);
  await page.keyboard.press('Home');
  check((await region())[0] === 0, 'Home took it to its bound, 0 s');

  // Markers: placed by a tap, dragged past another (it stays sorted, focus follows), deleted.
  await section.getByLabel('Place markers').check();
  await fresh();
  await page.mouse.click(pxOf(10), box.y + box.height / 2);
  const placed = await markers();
  check(placed.length === 3 && placed.some((m) => Math.abs(m - 10) < 0.02), `a tap at 10 s placed a marker: ${placed.join(', ')}`);
  await section.getByLabel('Place markers').uncheck();
  await fresh();
  await page.mouse.move(pxOf(placed[0]), box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(pxOf(8.5), box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  const moved = await markers();
  check(
    moved.join() === [...moved].sort((a, b) => a - b).join() && moved.some((m) => Math.abs(m - 8.5) < 0.02),
    `a marker dragged past another to 8.5 s, sorted: ${moved.join(', ')}`,
  );
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-valuetext'));
  check(focused === `${moved.find((m) => Math.abs(m - 8.5) < 0.02).toFixed(3)} s`, `focus followed it: ${focused}`);
  await page.keyboard.press('Delete');
  check((await markers()).length === 2, `Delete removed it: ${(await markers()).join(', ')}`);

  // A drag off the handles still pans the view.
  const view = async () => await wave.getAttribute('aria-valuetext');
  await fresh();
  await page.mouse.wheel(0, -400);
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
  await page.mouse.wheel(0, -600);
  const v0 = await view();
  // 0.3 of the view is clear of the region's edges and the markers wherever the zoom left them.
  await page.mouse.move(box.x + box.width * 0.3, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.1, box.y + 10, { steps: 5 });
  await page.mouse.up();
  const v1 = await view();
  check(v0 !== v1, `a drag off the handles panned the view: ${v0} → ${v1}`);
  if (process.env.SHOTS) await section.screenshot({ path: join(process.env.SHOTS, 'edit.png') });

  // A coarse pointer: 32 CSS px.
  const touch = await browser.newPage({ viewport: { width: 800, height: 900 }, hasTouch: true, isMobile: true });
  await touch.goto(`http://localhost:${port}/`);
  const handle = touch
    .locator('section', { has: touch.getByRole('heading', { name: /^Edit layers/ }) })
    .locator('.waveform .handle')
    .first();
  await handle.waitFor();
  const coarse = await handle.evaluate((el) => el.getBoundingClientRect().width);
  check(coarse >= 32, `on a coarse pointer a handle is ${coarse} CSS px wide (at least 32)`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (failures.length) {
  console.log(`${failures.length} failed`);
  process.exit(1);
}
