/**
 * Library build of the LMD compiler and widgets for the admin editor
 * (Learning v2 P2-02). `npm run build:widgets` runs it twice, after
 * `astro build`, so both ship with the site under /lx-widgets/:
 * - default: dist/lx-widgets/runtime/ — widget runtime + CSS, lazy chunks
 *   kept; loaded inside the admin's same-origin preview iframe;
 * - --mode lmd: dist/lx-widgets/lmd/ — the compiler (renderPreview,
 *   registryContract) as one ES module the admin imports.
 * File names are hashed; each folder has a manifest.json the admin reads to
 * find the current files, so the preview always matches the live site.
 */
import { defineConfig } from 'vite'

const lmd = process.argv.includes('lmd')

export default defineConfig({
  publicDir: false,
  build: {
    outDir: lmd ? 'dist/lx-widgets/lmd' : 'dist/lx-widgets/runtime',
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    manifest: 'manifest.json',
    lib: {
      entry: {
        [lmd ? 'lx-lmd' : 'lx-widgets']: lmd
          ? 'src/learning/bundle/lmd-entry.ts'
          : 'src/learning/bundle/widgets-entry.ts',
      },
      formats: ['es'],
      cssFileName: 'lx-widgets',
    },
    rollupOptions: {
      output: {
        entryFileNames: '[name]-[hash].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name]-[hash][extname]',
        ...(lmd ? { codeSplitting: false } : {}),
      },
    },
  },
})
