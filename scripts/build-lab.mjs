// Copy the Python lab runner and the pinned Pyodide core into dist/_lab.
// nginx serves that folder only on the lab hostname (deploy/nginx-public.conf).
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = join(root, 'node_modules/pyodide')
const { version } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'))
const worker = readFileSync(join(root, 'lab/worker.mjs'), 'utf8')
if (!worker.includes(`./vendor/pyodide/${version}/pyodide.mjs`))
  throw new Error(`lab/worker.mjs does not import Pyodide ${version}`)

const out = join(root, 'dist/_lab')
const vendor = join(out, 'vendor/pyodide', version)
rmSync(out, { recursive: true, force: true })
mkdirSync(vendor, { recursive: true })
for (const file of ['index.html', 'host.js', 'worker.mjs'])
  cpSync(join(root, 'lab', file), join(out, file))
for (const file of [
  'pyodide.mjs',
  'pyodide.asm.mjs',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
])
  cpSync(join(pkg, file), join(vendor, file))
console.log(`lab runner: ${out} (Pyodide ${version})`)
