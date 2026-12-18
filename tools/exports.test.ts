// Every path package.json exports exists, and the pure one stays inside src/dsp/: a consumer pinned at a tag
// (github:yggi/cell-ui#vX.Y.Z) resolves what it imports.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { exports: Record<string, Record<string, string>> };

describe('the exports', () => {
  it('name the four layers and the ui layer’s two sheets', () => {
    expect(Object.keys(pkg.exports)).toEqual(['./dsp', './web', './widgets', './ui', './ui/controls.css', './ui/layout.css']);
  });

  it('point at files that exist', () => {
    const missing = Object.values(pkg.exports)
      .flatMap((conditions) => Object.values(conditions))
      .filter((target) => !existsSync(join(ROOT, target)));
    expect(missing).toEqual([]);
  });

  it('keep the pure layer pure', () => {
    expect(Object.values(pkg.exports['./dsp']!).every((t) => t.startsWith('./src/dsp/'))).toBe(true);
  });

  it('ship no rune module, which a consumer’s dependency optimizer cannot read as TypeScript (decision 011)', () => {
    const runes = readdirSync(join(ROOT, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.svelte\.(ts|js)$/.test(f));
    expect(runes).toEqual([]);
  });
});
