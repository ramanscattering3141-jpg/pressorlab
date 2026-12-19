import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// The build stamps itself, so a page can say exactly which code it is running. A learner reporting
// something odd, or a reviewer signing content off, needs to be able to name the build.
const commit = (() => {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'unknown';
  }
})();
const buildDate = new Date().toISOString().slice(0, 10);

// Relative asset paths, so the built site works wherever it is served from: the root of a domain,
// a project path on GitHub Pages, or a folder opened from disk.
export default defineConfig({
  base: './',
  define: {
    __BUILD_COMMIT__: JSON.stringify(commit),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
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
