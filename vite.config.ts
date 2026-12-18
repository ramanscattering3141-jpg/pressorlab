import { defineConfig } from 'vite';

// Relative asset paths, so the built site works wherever it is served from: the root of a domain,
// a project path on GitHub Pages, or a folder opened from disk.
export default defineConfig({
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2022' },
  server: { host: true },
});
