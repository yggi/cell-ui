// Tier 4 of the ui layer and the widgets lifted with it (decision 014) in headless Chromium, on the demo: a lamp that
// asks to look steadied once opened, a status tile's ⋯ menu, the transposition's steps and semitones, the recorder's
// trigger moved by its keys and its clip latched and cleared, the lanes drawing, the atlas zoomed and a sound chosen;
// a device's face (decision 016) choosing, and at its own size laid out as the face contract's vectors say.
// By hand, not in verify (about 15 s):
//   node tools/faces/e2e.mjs        (starts Vite on a free port, and stops it)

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
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${port}/`);
  const faces = page.locator('section.sheet', { has: page.getByRole('heading', { name: 'Device faces' }) });
  await faces.scrollIntoViewIfNeeded();

  // A lamp asking to look pulses until opened, then holds steady.
  const look = faces.getByRole('button', { name: 'look: A lamp look' });
  check(!(await look.getAttribute('class')).includes('seen'), 'a lamp asking to look is not yet seen');
  await look.click();
  check((await look.getAttribute('class')).includes('seen'), 'opened, it is seen');

  // A tile's ⋯ holds its way in and its actions.
  await faces.getByRole('button', { name: 'More for Space' }).click();
  check(await faces.getByRole('menuitem', { name: 'Open Space' }).isVisible(), 'a tile’s ⋯ opens its menu');
  await page.keyboard.press('Escape');

  // The transposition: a step, then a semitone up, named in words.
  const transpose = faces.getByRole('group', { name: 'Transpose' });
  await transpose.getByRole('button', { name: '+5th' }).click();
  await transpose.getByRole('button', { name: 'A semitone up' }).click();
  const figure = await transpose.getByLabel('Transpose, in semitones').textContent();
  check(figure === '+8', `a fifth and a semitone up reads +8: ${figure}`);

  // A device's face: a choice key shows its part in both, and at 320 x 240 each area is where the contract puts it.
  const fits = faces.getByLabel('The face fitting its pane');
  const sized = faces.getByLabel('The face at 320 by 240');
  await fits.getByRole('radio', { name: 'Lab' }).click();
  check((await sized.getByRole('radio', { name: 'Lab' }).getAttribute('aria-checked')) === 'true', 'a choice made on one face is made on the other');
  check(await fits.getByText('Wheel 3').isVisible(), "the choice's part is drawn");
  const boxes = await sized.locator('.face > .area').evaluateAll((as) =>
    as.map((a) => {
      const r = a.getBoundingClientRect(),
        f = a.parentElement.getBoundingClientRect();
      return [r.x - f.x - 1, r.y - f.y - 1, r.width, r.height].map(Math.round);
    }),
  );
  check(
    JSON.stringify(boxes) ===
      JSON.stringify([
        [0, 0, 320, 44],
        [0, 48, 320, 140],
        [0, 192, 320, 44],
      ]),
    `the areas at 320 x 240 are the contract's: ${JSON.stringify(boxes)}`,
  );

  const live = page.locator('section.sheet', { has: page.getByRole('heading', { name: 'Live and the atlas' }) });
  await live.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);

  // The recorder's trigger moved by its keys, within its range.
  const handle = live.getByRole('slider', { name: 'Trigger line' });
  const before = Number(await handle.getAttribute('aria-valuenow'));
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  const after = Number(await handle.getAttribute('aria-valuenow'));
  check(after === before + 7, `the trigger moves 1 dB and 6 with Shift: ${before} → ${after}`);
  await page.keyboard.press('End');
  check(Number(await handle.getAttribute('aria-valuenow')) === -6, 'End puts it at the top of its range');

  // Its meter reads the struck tone, and a gain over full scale latches the clip until it is pressed.
  const readout = await live.locator('output.db').first().textContent();
  check(/^[−+]?\d+\.\d$/.test(readout ?? ''), `the meter says a level in dB: ${readout}`);
  await live.locator('input[type="range"]').fill('12');
  await page.waitForTimeout(1800);
  const clip = live.locator('button.clip');
  check((await clip.textContent())?.trim() === 'Over', `12 dB over a 0.9 peak latches the gain's clip: ${await clip.textContent()}`);
  await live.locator('input[type="range"]').fill('0');
  await clip.click();
  check(await clip.isDisabled(), 'pressed, the clip clears');

  // The lanes and the flow draw on their canvases.
  const inked = await live.locator('canvas').evaluateAll((cs) =>
    cs.map((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) n += d[i] > 0 ? 1 : 0;
      return n;
    }),
  );
  check(inked.length === 3 && inked.every((n) => n > 1000), `the flow, its meter and the lanes draw: ${inked.join(', ')} px`);

  // The atlas zoomed by its tool, and a sound chosen by the keys.
  const atlas = live.getByRole('figure', { name: '600 sounds' });
  await live.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(500);
  const zoom = Number(await atlas.getAttribute('data-zoom'));
  check(zoom > 1.5, `zoom in steps the zoom: ×${zoom}`);
  await live.getByRole('button', { name: 'All of it' }).click();
  await atlas.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  check((await atlas.locator('[data-chosen], .chosen').count()) > 0, 'an arrow chooses a sound');

  check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors.join('; ')}` : ''}`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
