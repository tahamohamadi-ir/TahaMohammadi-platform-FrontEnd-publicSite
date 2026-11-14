/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config'

export default getViteConfig({
  test: {
    environment: 'node',
    // Tests that build the site must see the honest empty states, not the saved snapshot.
    env: { PUBLIC_CONTENT_SNAPSHOT_DIR: 'no-such-dir' },
    fileParallelism: false,
    dangerouslyIgnoreUnhandledErrors: true,
    pool: 'forks',
    testTimeout: 60000,
    hookTimeout: 60000,
    teardownTimeout: 60000,
  },
})
