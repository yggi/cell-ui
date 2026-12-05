import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The demo is the dev page: every widget on test signals, and where the contact sheets are shot from.
  root: 'demo',
  base: './',
  plugins: [svelte({ configFile: join(import.meta.dirname, 'svelte.config.js') })],
  build: { outDir: '../dist', emptyOutDir: true },
  test: { root: '.', include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
