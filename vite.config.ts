import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Relative asset paths, so the built site works wherever it is served from: the root of a domain,
// a project path on GitHub Pages, or a folder opened from disk.
export default defineConfig({
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    target: 'es2022',
    // Two applications from one repository: version 1 at the root, version 2 at /v2/. They share no
    // source — v2/src is a fork — so that work on v2 cannot change what v1 does.
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        v2: resolve(import.meta.dirname, 'v2/index.html'),
      },
    },
  },
  server: { host: true },
});
