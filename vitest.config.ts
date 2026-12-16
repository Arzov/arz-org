import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup-dom.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Each database-backed file boots an isolated PostgreSQL WASM engine; bound CPU/memory contention.
    maxWorkers: 2,
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/**/*.ts', 'apps/web/src/**/*.{ts,tsx}', 'packages/**/src/**/*.ts'],
      // Process entry points run in child processes (startup, operator commands); their behavior is tested end to end.
      // The agent office's WebGL renderer and interior cannot run without a GPU context (jsdom has none); its states, layout, paths and view
      // are tested, and the drawing is checked visually.
      exclude: ['**/main.ts', '**/main.tsx', '**/import-cli.ts', '**/database-cli.ts', 'apps/web/src/office/scene.ts', 'apps/web/src/office/interior.ts', 'apps/web/src/office/figure.ts'],
      reporter: ['text', 'json', 'json-summary'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
});
