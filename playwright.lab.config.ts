import { defineConfig } from '@playwright/test'

/** Python lab runner tests. Needs `node scripts/build-lab.mjs` first. */
export default defineConfig({
  testDir: './tests/lab',
  testMatch: '**/*.e2e.ts',
  timeout: 90_000,
  use: { browserName: 'chromium' },
})
