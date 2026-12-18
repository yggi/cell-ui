// The ui layer's boundary (decision 009), lifted from yggi/cell-universe tools/ui.test.ts @ e55a156: `src/ui/` imports
// nothing but itself and Svelte, reads no colour, size or font but its own tokens and what it sets itself, names every
// token once, and gives each a default in `controls.css`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pitchHex } from '../src/dsp/pitch-colour';
import { UI_TOKENS } from '../src/ui/tokens';
import { KEY_TOKENS, TOKENS } from '../src/web/tokens';

const UI = join(import.meta.dirname, '..', 'src/ui');
const files = readdirSync(UI).filter((f) => /\.(ts|svelte|css)$/.test(f) && !f.endsWith('.test.ts'));
const read = (f: string) => readFileSync(join(UI, f), 'utf8');

describe('the ui layer (decision 009)', () => {
  it('imports nothing but itself and Svelte', () => {
    for (const f of files) {
      const from = [...read(f).matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!);
      for (const m of from) expect(m === 'svelte' || m.startsWith('svelte/') || (m.startsWith('./') && !m.includes('/', 2)), `${f} imports ${m}`).toBe(true);
    }
  });

  it('reads no colour, size or font but its tokens and what it sets itself', () => {
    for (const f of files) {
      const text = read(f);
      const own = new Set([...text.matchAll(/(--[a-z][\w-]*)\s*:/g), ...text.matchAll(/style:(--[a-z][\w-]*)/g)].map((m) => m[1]!));
      for (const [, name] of text.matchAll(/var\((--[a-z][\w-]*)/g))
        expect(name!.startsWith('--cell-ui-') ? (UI_TOKENS as readonly string[]).includes(name!) : own.has(name!), `${f} reads ${name}`).toBe(true);
    }
  });

  it('gives every token a dark default, and repeats none of the views’', () => {
    const defaults = read('controls.css');
    for (const t of UI_TOKENS) expect(defaults, `${t}'s default`).toContain(`${t}:`);
    expect(UI_TOKENS.filter((t) => [...TOKENS, ...Object.keys(KEY_TOKENS)].includes(t))).toEqual([]);
    expect(new Set(UI_TOKENS).size).toBe(UI_TOKENS.length);
  });

  it('colours the hairline’s spectrum by the hub’s pitch-colour v2 at the fourth octave (decision 012)', () => {
    const spectrum = /--cell-ui-spectrum:\s*linear-gradient\(([^;]*)\);/.exec(read('controls.css'))![1]!;
    const stops = [...spectrum.matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]);
    expect(stops).toEqual([...Array.from({ length: 12 }, (_, i) => pitchHex(60 + i)), pitchHex(60)]);
  });

  // a widget's own fallbacks (`--cell-ui-default-*`, `--cell-ui-look-*`) are set by it from a named token's
  it('leaves no widget reading a --cell-ui-* token nobody names', () => {
    const named = new Set<string>([...UI_TOKENS, ...TOKENS, ...Object.keys(KEY_TOKENS)]);
    const root = join(import.meta.dirname, '..', 'src');
    const all = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? all(join(dir, e.name)) : /\.(ts|svelte|css)$/.test(e.name) ? [join(dir, e.name)] : [],
      );
    for (const f of [...all('widgets'), ...all('web')]) {
      const text = readFileSync(join(root, f), 'utf8');
      const own = new Set([...text.matchAll(/(--cell-ui-[\w-]+)\s*:/g), ...text.matchAll(/style:(--cell-ui-[\w-]+)/g)].map((m) => m[1]!));
      for (const [, name] of text.matchAll(/(?:var\(|getPropertyValue\(`|')(--cell-ui-[\w-]+)/g))
        if (!/^--cell-ui-(default|look)-/.test(name!)) expect(named.has(name!) || own.has(name!), `${f} reads ${name}`).toBe(true);
    }
  });
});
