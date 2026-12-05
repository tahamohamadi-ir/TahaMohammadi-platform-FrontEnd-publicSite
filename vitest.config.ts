/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config'

export default getViteConfig({
  test: {
    environment: 'node',
    // Test builds get only the Home page from a fixture snapshot, so every other
    // family keeps its honest empty state.
    env: { PUBLIC_CONTENT_SNAPSHOT_DIR: 'tests/fixtures/content-snapshot' },
    fileParallelism: false,
    dangerouslyIgnoreUnhandledErrors: true,
    pool: 'forks',
    testTimeout: 60000,
    hookTimeout: 60000,
    teardownTimeout: 60000,
  },
})
