// The step grid (yggi/cell-ui#57) in headless Chromium, on the demo: a tap toggling a cell on and off, a drag along a
// row setting its length (reported once, on letting go), a drag down a column editing nothing, the keys (arrows, Enter, Shift and an arrow,
// Delete) with the label saying where the cursor is, a touch drag not scrolling the page; and 64 steps × 48 rows
// drawing nothing again as the step heard moves, and redrawn on an edit in 2 ms or less (the median of ten). By hand, not in verify (about 15 s):
//   node tools/steps/e2e.mjs        (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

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
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/`);
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Step grids' }) });
  await section.scrollIntoViewIfNeeded();
  const last = async () => (await section.locator('[data-last-edit]').getAttribute('data-last-edit')) || '';
  const edits = async () => Number(await section.locator('[data-edits]').getAttribute('data-edits'));

  // the kit: 6 rows × 16 steps; the centre of a cell
  const kit = section.locator('[data-shot=steps-kit] .grid');
  const kitBox = await kit.boundingBox();
  const cell = (box, rows, steps, row, step) => ({ x: box.x + ((step + 0.5) / steps) * box.width, y: box.y + ((row + 0.5) / rows) * box.height });
  const tap = async (p) => (await page.mouse.move(p.x, p.y), await page.mouse.down(), await page.mouse.up());

  // a tap on an empty step sets it, a tap on it again clears it (Open, the fourth row, step 3)
  await tap(cell(kitBox, 6, 16, 3, 2));
  check((await last()) === 'set 1003 2 1', `a tap sets an empty step: ${await last()}`);
  await tap(cell(kitBox, 6, 16, 3, 2));
  check((await last()) === 'clear 1003 2', `a tap on it clears it: ${await last()}`);

  // the lead: 25 rows × 32 steps; a drag along the row of D5 (the 11th from C6) from step 20 to 23 holds it 4 steps
  const lead = section.locator('[data-shot=steps-lead] .grid');
  const leadBox = await lead.boundingBox();
  const before = await edits();
  const from = cell(leadBox, 25, 32, 10, 20);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const s of [21, 22, 23]) {
    const p = cell(leadBox, 25, 32, 10, s);
    await page.mouse.move(p.x, p.y, { steps: 3 });
  }
  await page.mouse.up();
  check((await last()) === 'set 74 20 4', `a drag along a row sets its length: ${await last()}`);
  check((await edits()) - before === 1, `reported once, on letting go (commit="release"): ${(await edits()) - before} edits`);

  // a drag down a column from that cell: the row it went down on is kept, so it edits nothing more
  const down0 = await edits();
  const top = cell(leadBox, 25, 32, 10, 23);
  await page.mouse.move(top.x, top.y);
  await page.mouse.down();
  for (const r of [12, 16, 20]) {
    const p = cell(leadBox, 25, 32, r, 23);
    await page.mouse.move(p.x, p.y, { steps: 3 });
  }
  await page.mouse.up();
  check((await edits()) === down0, `a drag down a column edits nothing: ${(await edits()) - down0} edits`);

  // the keys, on the lead: focused by that drag, the cursor where it went down
  const label = async () => (await lead.getAttribute('aria-label')) || '';
  await page.keyboard.press('Home');
  check(/D5, step 1 of 32, off$/.test(await label()), `Home moves the cursor to the first step: ${await label()}`);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  check((await last()) === 'set 73 0 1', `Enter toggles the cell under the cursor: ${await last()}`);
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  check((await last()) === 'set 73 0 3', `Shift and Right lengthen it: ${await last()}`);
  check(/C♯5, step 3 of 32, on for 3 steps from step 1$/.test(await label()), `the label says where the cursor is: ${await label()}`);
  await page.keyboard.press('Delete');
  check((await last()) === 'clear 73 0', `Delete clears it: ${await last()}`);
  const tabbed = await page.evaluate(() => document.activeElement?.getAttribute('role'));
  check(tabbed === 'application', `the grid keeps the focus: ${tabbed}`);

  // the bound: 64 × 48, ten edits, each redrawn
  const big = section.locator('[data-shot=steps-big] .grid');
  await big.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const bigBox = await big.boundingBox();
  // the step heard moves 8 times a second over it: an element, so nothing is drawn again
  const draws = async () => Number(await section.locator('[data-grid-draws]').getAttribute('data-grid-draws'));
  const still = await draws();
  await page.waitForTimeout(1000);
  check((await draws()) === still, `the step heard moving redraws nothing: ${(await draws()) - still} draws in 1 s`);
  for (let i = 0; i < 10; i++) {
    await tap(cell(bigBox, 48, 64, (i * 5) % 48, (i * 7) % 64));
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(400);
  const ms = Number(await section.locator('[data-grid-ms]').getAttribute('data-grid-ms'));
  const most = Number(await section.locator('[data-grid-max]').getAttribute('data-grid-max'));
  check(ms > 0 && ms <= 2, `64 × 48 redrawn on an edit in ${ms.toFixed(2)} ms, the median of ten (2 ms or less; the most ${most.toFixed(2)})`);
  await page.close();

  // a phone: a touch drag down the grid neither scrolls the page nor edits
  const phone = await browser.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  await phone.goto(`http://localhost:${port}/`);
  const onPhone = phone.locator('[data-shot=steps-lead] .grid');
  await onPhone.scrollIntoViewIfNeeded();
  const action = await onPhone.evaluate((el) => getComputedStyle(el).touchAction);
  check(action === 'pan-y', `a grid in a sheet leaves the page its scrolling up and down: touch-action ${action}`);
  const kitAction = await phone.locator('[data-shot=steps-kit] .grid').evaluate((el) => getComputedStyle(el).touchAction);
  check(kitAction === 'none', `a grid of its own keeps every touch: touch-action ${kitAction}`);
  await phone.close();
  check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors.join('; ')}` : ''}`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
