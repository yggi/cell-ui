// The keys and the roll (yggi/cell-ui#10, #11) in headless Chromium, on the demo: white keys at least 44 CSS px on a
// coarse pointer, three fingers holding a chord and letting it go, the arrows and Enter on a focused key, a tap on the
// roll finding its note, 10,000 notes panned and zoomed at 30 frames a second or more, each draw under 33 ms; and the
// tuner (#12) reading a sine within a cent from A0 to C8, holding it through silence, a look under 1 ms of the page.
// By hand, not in verify (about 25 s):
//   node tools/keys/e2e.mjs        (starts Vite on a free port, and stops it; SHOTS=<dir> also shoots keys.png, roll.png, tuner.png)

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
  // A phone: a coarse pointer.
  const phone = await browser.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  await phone.goto(`http://localhost:${port}/`);
  const phoneKeys = phone.locator('section', { has: phone.getByRole('heading', { name: 'Keys' }) });
  await phoneKeys.locator('button.white').first().waitFor();
  const narrowest = await phoneKeys.locator('button.white').evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().width)));
  check(narrowest >= 44, `a white key is ${narrowest.toFixed(1)} CSS px wide on a coarse pointer (at least 44)`);
  await phone.close();

  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  await page.goto(`http://localhost:${port}/`);
  const keys = page.locator('section', { has: page.getByRole('heading', { name: 'Keys' }) });
  await keys.scrollIntoViewIfNeeded();
  const pressed = async () => (await keys.locator('[data-pressed]').getAttribute('data-pressed')) || '';
  const last = async () => keys.locator('[data-last]').getAttribute('data-last');

  // Three fingers, a chord: C4, E4, G4 down together, then lifted one by one.
  const chord = ['C4', 'E4', 'G4'];
  for (const [i, name] of chord.entries()) {
    const key = keys.getByRole('button', { name, exact: true });
    const b = await key.boundingBox();
    await key.dispatchEvent('pointerdown', { pointerId: 10 + i, pointerType: 'touch', isPrimary: i === 0, button: 0, clientX: b.x + b.width / 2, clientY: b.y + b.height * 0.9 });
  }
  check((await pressed()) === '60 64 67', `three fingers hold a chord: ${await pressed()}`);
  check(/^G4 v1[01]\d$/.test(await last()), `struck low on the key, loud: ${await last()}`);
  for (const [i, name] of chord.entries()) await keys.getByRole('button', { name, exact: true }).dispatchEvent('pointerup', { pointerId: 10 + i, pointerType: 'touch' });
  check((await pressed()) === '', `each lets go as its finger lifts: "${await pressed()}"`);

  // A finger sliding: down on C4, across D4 to E4, each struck and let go in turn (decision 011).
  const at = async (name, along = 0.9) => {
    const b = await keys.getByRole('button', { name, exact: true }).boundingBox();
    return { clientX: b.x + b.width / 2, clientY: b.y + b.height * along };
  };
  const surface = keys.locator('.cell-ui-keys');
  const heard = [];
  await page.exposeFunction('heard', (s) => heard.push(s));
  await surface.evaluate((el) =>
    new MutationObserver(() => window.heard(el.closest('section').querySelector('[data-pressed]').getAttribute('data-pressed'))).observe(
      el.closest('section').querySelector('[data-pressed]'),
      { attributes: true },
    ),
  );
  await surface.dispatchEvent('pointerdown', { pointerId: 20, pointerType: 'touch', button: 0, ...(await at('C4')) });
  await surface.dispatchEvent('pointermove', { pointerId: 20, pointerType: 'touch', ...(await at('D4')) });
  await surface.dispatchEvent('pointermove', { pointerId: 20, pointerType: 'touch', ...(await at('E4')) });
  await surface.dispatchEvent('pointerup', { pointerId: 20, pointerType: 'touch', ...(await at('E4')) });
  check(heard.join(',') === '60,62,64,', `a finger slides C4, D4, E4, each let go as the next sounds: ${heard.join(',')}`);

  // Two fingers on one key: it sounds until the last lifts.
  await surface.dispatchEvent('pointerdown', { pointerId: 21, pointerType: 'touch', button: 0, ...(await at('A4')) });
  await surface.dispatchEvent('pointerdown', { pointerId: 22, pointerType: 'touch', button: 0, ...(await at('A4')) });
  await surface.dispatchEvent('pointerup', { pointerId: 21, pointerType: 'touch', ...(await at('A4')) });
  check((await pressed()).includes('69'), 'two fingers on A4: one lifts, it still sounds');
  await surface.dispatchEvent('pointerup', { pointerId: 22, pointerType: 'touch', ...(await at('A4')) });
  check((await pressed()) === '', 'the last lifts, it lets go');

  // Shown and sounding drawn apart: a score's notes faint, MIDI in full.
  await keys.getByLabel('Shown to read').check();
  await keys.getByLabel('Sounding from elsewhere').check();
  await page.waitForTimeout(500);
  const lit = await keys
    .locator('.cell-ui-keys button')
    .evaluateAll((els) => ({ shown: els.filter((e) => e.classList.contains('shown')).length, on: els.filter((e) => e.classList.contains('on')).length }));
  check(lit.shown >= 1 && lit.on === 1, `notes to read lit faintly (${lit.shown}), one sounding lit full (${lit.on})`);
  await keys.getByLabel('Shown to read').uncheck();
  await keys.getByLabel('Sounding from elsewhere').uncheck();

  // The switcher: an octave up moves the span by 12.
  await keys.getByRole('button', { name: 'Octave up' }).click();
  check((await keys.getByRole('button', { name: 'C6', exact: true }).count()) === 1, 'an octave up shows C6');
  await keys.getByRole('button', { name: 'Octave down' }).click();

  // One tab stop: the arrows move along, Enter plays the key focused, at 100 with velocity off.
  await keys.getByLabel('Velocity from where a key is struck').uncheck();
  await keys.getByRole('button', { name: 'C4', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  check(focused === 'D4', `the arrows move the focus along: ${focused}`);
  await page.keyboard.down('Enter');
  check((await last()) === 'D4 v100' && (await pressed()) === '62', `Enter holds it: ${await last()}, ${await pressed()}`);
  await page.keyboard.up('Enter');
  check((await pressed()) === '', 'and lets it go');
  const tabStops = await keys.locator('button[tabindex="0"]').count();
  check(tabStops === 1, `the keys are one tab stop (${tabStops})`);
  if (process.env.SHOTS) await keys.screenshot({ path: join(process.env.SHOTS, 'keys.png') });

  // The pads: two struck at once, the lower louder; a finger sliding to the next strikes it.
  const padSection = page.locator('section', { has: page.getByRole('heading', { name: 'Pads' }) });
  const padsEl = padSection.locator('.cell-ui-pads');
  const pad = async (name, along) => {
    const b = await padSection.getByRole('button', { name, exact: false }).first().boundingBox();
    return { clientX: b.x + b.width / 2, clientY: b.y + b.height * along };
  };
  await padsEl.dispatchEvent('pointerdown', { pointerId: 30, pointerType: 'touch', button: 0, ...(await pad('Drum 1,', 0.95)) });
  const padLast = async () => padSection.locator('[data-pad-last]').getAttribute('data-pad-last');
  check(/^36 v12\d$/.test(await padLast()), `a pad struck low is loud: ${await padLast()}`);
  await padsEl.dispatchEvent('pointermove', { pointerId: 30, pointerType: 'touch', ...(await pad('Drum 2,', 0.1)) });
  check(/^37 v[34]\d$/.test(await padLast()), `sliding onto the next strikes it, high and soft: ${await padLast()}`);
  await padsEl.dispatchEvent('pointerup', { pointerId: 30, pointerType: 'touch', ...(await pad('Drum 2,', 0.1)) });
  check((await pressed()) === '', 'the pads let go');
  if (process.env.SHOTS) await padSection.screenshot({ path: join(process.env.SHOTS, 'pads.png') });

  // The roll: a tap on a note finds it.
  const rolls = page.locator('section', { has: page.getByRole('heading', { name: 'Piano roll' }) });
  await rolls.scrollIntoViewIfNeeded();
  const roll = rolls.locator('.roll').first().locator('[role="slider"]');
  const rb = await roll.boundingBox();
  // E4 (64) at 1.0–1.45 s, of 0–7 s; rows 48 to 67, top 67
  const x = rb.x + (1.2 / 7) * rb.width;
  const y = rb.y + ((67.5 - 64) / 20) * rb.height;
  await page.mouse.click(x, y);
  const picked = await rolls.locator('[data-picked]').getAttribute('data-picked');
  check(picked === 'E4 at 1.00 s (note 2)', `a tap finds the note under it: ${picked}`);

  // 10,000 notes: zoomed and panned by the wheel for 2 s, frames counted.
  const many = rolls.locator('.roll.tall [role="slider"]');
  await many.scrollIntoViewIfNeeded();
  const draws = async () => Number(await rolls.locator('[data-draws]').getAttribute('data-draws'));
  const before = await draws();
  // a wheel event a frame, sent in the page, so what is measured is the roll's pace and not the driver's
  const { fps, worst } = await many.evaluate(
    (el) =>
      new Promise((resolve) => {
        const r = el.getBoundingClientRect();
        let n = 0;
        let worst = 0;
        let prev = performance.now();
        const t0 = prev;
        const tick = (t) => {
          n++;
          worst = Math.max(worst, t - prev);
          prev = t;
          const zoom = n % 2 === 0;
          el.dispatchEvent(
            new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              clientX: r.x + r.width / 2,
              clientY: r.y + r.height / 2,
              deltaX: zoom ? 0 : 40,
              deltaY: zoom ? (n % 4 === 0 ? -30 : 30) : 0,
            }),
          );
          if (t - t0 < 2000) requestAnimationFrame(tick);
          else resolve({ fps: (n * 1000) / (t - t0), worst });
        };
        requestAnimationFrame(tick);
      }),
  );

  const drawn = (await draws()) - before;
  const ms = Number(await rolls.locator('[data-ms]').getAttribute('data-ms'));
  console.log(`10,000 notes: ${drawn} draws in 2 s, ${ms} ms a draw, the page at ${fps.toFixed(1)} fps, the longest frame ${worst.toFixed(0)} ms`);
  check(fps >= 30, `the page keeps ${fps.toFixed(1)} fps while panning and zooming (at least 30)`);
  check(drawn / 2 >= 30, `the roll redraws ${(drawn / 2).toFixed(0)} times a second (at least 30)`);
  check(ms < 33, `a draw of the roll takes ${ms} ms (under 33)`);
  if (process.env.SHOTS) await rolls.screenshot({ path: join(process.env.SHOTS, 'roll.png') });

  // The tuner: a sine computed in the page, read in the worker within a cent, held through silence, a look cheap.
  const tuner = page.locator('section', { has: page.getByRole('heading', { name: 'Tuner' }) });
  await tuner.scrollIntoViewIfNeeded();
  const tuning = async () => (await tuner.locator('[data-tuning]').getAttribute('data-tuning')) || '';
  const set = (n, v) => tuner.locator('input[type=range]').nth(n).fill(String(v));
  const settle = async (want) => {
    for (let i = 0; i < 40; i++) {
      const [midi, cents] = (await tuning()).split(' ').map(Number);
      if (midi === want[0] && Math.abs(cents - want[1]) < 1) return [midi, cents];
      await page.waitForTimeout(50);
    }
    return (await tuning()).split(' ').map(Number);
  };
  for (const [note, cents] of [
    [45, -12],
    [21, 20],
    [69, 2],
    [108, -30],
  ]) {
    await set(0, note);
    await set(1, cents);
    const [midi, read] = await settle([note, cents]);
    check(midi === note && Math.abs(read - cents) < 1, `${note} off by ${cents} cents reads as ${midi} off by ${read} (within 1 cent)`);
  }
  if (process.env.SHOTS) await tuner.screenshot({ path: join(process.env.SHOTS, 'tuner.png') });
  await tuner.locator('input[type=checkbox]').uncheck();
  const silent = Date.now();
  while ((await tuning()) && Date.now() - silent < 2000) await page.waitForTimeout(25);
  const heldMs = Date.now() - silent;
  check(heldMs >= 250 && heldMs < 1000, `a reading is held ${heldMs} ms into silence (six looks of 50 ms, then gone)`);
  const [looks, mean, longest] = ((await tuner.locator('[data-looks]').getAttribute('data-looks')) || '').split(' ').map(Number);
  console.log(`the tuner: ${looks} looks, ${mean} ms of the page's a look on average, the most ${longest} ms (the sine computed in the page included)`);
  check(mean < 1, `a look takes ${mean} ms of the main thread on average (under 1)`);
} catch (e) {
  failures.push(String(e));
  console.error(e);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (failures.length) {
  console.error(`${failures.length} failed`);
  process.exit(1);
}
