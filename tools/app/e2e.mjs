// The ui layer's app machinery (decision 013) in headless Chromium, on the demo, with yggi/cell-ui#26's bounds: a tree
// of 5,000 open rows whose arrows move the focus in under 16 ms a key, a palette of 5,000 commands filtered in under
// 8 ms a keystroke and run by Enter, a notice toasted and listed, a dialog answered no by Escape.
// By hand, not in verify (about 15 s):
//   node tools/app/e2e.mjs        (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const failures = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failures.push(what));

// A key sent in the page, timed to the end of the work it starts: the handler, Svelte's flush (microtasks) and the
// layout it forces; not the paint after, which the browser does on its own frame and the page's other work shares.
const TIMED = `async (key, n) => {
  const tick = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => queueMicrotask(r)); };
  const times = [];
  for (let i = 0; i < n; i++) {
    const el = document.activeElement;
    const t0 = performance.now();
    if (key.length === 1 && el instanceof HTMLInputElement) {
      el.value += key;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: key }));
    } else el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await tick();
    document.activeElement?.getBoundingClientRect();
    document.body.offsetHeight;
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return { median: times[times.length >> 1], worst: times[times.length - 1] };
}`;

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${port}/app.html`);
  const app = page.locator('section', { has: page.getByRole('heading', { name: 'The ui layer: tree, palette, notices, dialogs' }) });
  await app.scrollIntoViewIfNeeded();

  // The tree: 5,000 rows open, one tab stop, the arrows moving the focus.
  const rows = await app.locator('[role="treeitem"]').count();
  check(rows === 5000, `the tree draws ${rows} rows open (5,000)`);
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  const idle = await page.evaluate(`(${TIMED})('Shift', 30)`);
  console.log(`a key that does nothing: ${idle.median.toFixed(2)} ms (the page's own frames, the measure's floor)`);
  await app.locator('[role="treeitem"][tabindex="0"]').focus();
  const tree = await page.evaluate(`(${TIMED})('ArrowDown', 60)`);
  const at = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 12));
  check(/^Page 1\.60/.test(at ?? ''), `60 ArrowDowns move the focus to the 60th page: ${at}`);
  check(tree.median < 16, `the tree moves its focus in ${tree.median.toFixed(2)} ms a key, the worst ${tree.worst.toFixed(1)} (under 16)`);

  // The palette: 5,000 commands, a keystroke filtering them, Enter running the first.
  await app.getByRole('button', { name: 'Palette (5,000 commands)' }).click();
  const input = page.getByRole('dialog').locator('input').first();
  await input.waitFor();
  await input.focus();
  const typed = await page.evaluate(`(${TIMED})('9', 3)`);
  check(typed.median < 8, `the palette filters 5,000 commands in ${typed.median.toFixed(2)} ms a keystroke, the worst ${typed.worst.toFixed(1)} (under 8)`);
  await page.keyboard.press('Enter');
  const ran = await app.locator('[data-ran]').getAttribute('data-ran');
  check(/^item \d*999\d*$/.test(ran ?? '') || /999/.test(ran ?? ''), `Enter runs the first match of "999": ${ran}`);

  // A notice: toasted, then listed to read again.
  await app.getByRole('button', { name: 'Notify', exact: true }).click();
  const toast = await page.getByText('Saved').count();
  check(toast >= 2, `a notice is toasted and listed (${toast} places)`);

  // A dialog: Escape answers no.
  await app.getByRole('button', { name: 'Ask' }).click();
  await page.getByRole('dialog').getByText('Delete 3 pages?').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const answer = await app.locator('[data-answer]').getAttribute('data-answer');
  check(answer === 'false', `Escape answers the question no: ${answer}`);

  check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors.join('; ')}` : ''}`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
