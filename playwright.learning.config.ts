import { defineConfig } from '@playwright/test'

/**
 * Learning v2 Q4 scenario against a deployed site (no local build).
 * LX_SITE_URL=https://tahamohamadi.ir npx playwright test -c playwright.learning.config.ts
 */
const siteUrl = process.env.LX_SITE_URL?.trim().replace(/\/+$/, '')

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/learning-q4.e2e.ts',
  use: {
    baseURL: siteUrl || 'http://127.0.0.1:1',
    browserName: 'chromium',
    acceptDownloads: true,
  },
})
