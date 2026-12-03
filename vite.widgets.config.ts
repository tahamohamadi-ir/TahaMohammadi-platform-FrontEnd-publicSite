/**
 * Library build of the LMD compiler and widgets for the admin editor
 * (Learning v2 P2-02). `npm run build:widgets` runs it twice:
 * - default: dist-widgets/runtime/ — widget runtime + CSS, lazy chunks kept,
 *   served by the admin from public/lx-widgets/ inside the preview iframe;
 * - --mode lmd: dist-widgets/lx-lmd.js — the compiler as one ES module the
 *   admin imports.
 */
import { defineConfig } from 'vite'

const lmd = process.argv.includes('lmd')

export default defineConfig({
  publicDir: false,
  build: {
    outDir: lmd ? 'dist-widgets/lmd' : 'dist-widgets/runtime',
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    lib: {
      entry: lmd
        ? 'src/learning/bundle/lmd-entry.ts'
        : 'src/learning/bundle/widgets-entry.ts',
      formats: ['es'],
      fileName: lmd ? 'lx-lmd' : 'lx-widgets',
      cssFileName: 'lx-widgets',
    },
    rollupOptions: {
      output: lmd ? { codeSplitting: false } : {},
    },
  },
})
