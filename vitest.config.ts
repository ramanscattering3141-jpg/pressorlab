import { defineConfig } from 'vitest/config';

// The engine tests settle the circulation over many simulated minutes, so they need room.
export default defineConfig({ test: { include: ['tests/**/*.test.ts', 'v2/tests/**/*.test.ts'], testTimeout: 60000 } });
