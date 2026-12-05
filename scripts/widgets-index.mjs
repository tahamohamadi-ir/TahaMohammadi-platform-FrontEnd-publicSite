// Write dist/lx-widgets/index.json after `build:widgets`: the URLs of the
// current (hashed) LMD compiler, widget runtime and CSS. The admin preview
// reads this file to load exactly what the live site renders with.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = join(
  resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  'dist/lx-widgets',
)
const read = (dir) =>
  Object.values(
    JSON.parse(readFileSync(join(base, dir, 'manifest.json'), 'utf8')),
  )
const lmd = read('lmd').find((e) => e.isEntry)
const runtime = read('runtime')
const js = runtime.find((e) => e.isEntry)
const css = runtime.find((e) => e.file.endsWith('.css'))
if (!lmd || !js || !css)
  throw new Error('lx-widgets manifest is missing an entry')
const index = {
  version: 1,
  lmd: `/lx-widgets/lmd/${lmd.file}`,
  js: `/lx-widgets/runtime/${js.file}`,
  css: `/lx-widgets/runtime/${css.file}`,
}
writeFileSync(join(base, 'index.json'), JSON.stringify(index, null, 2) + '\n')
console.log('lx-widgets:', index)
