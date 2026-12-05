// Write contracts/lx-widgets.schema.json from src/learning/registry.ts (P2-01).
// `--check` fails when the committed file is out of date.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format } from 'prettier'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'contracts/lx-widgets.schema.json')
const { registryContract } = await import('../src/learning/registry.ts')
const json = JSON.stringify(registryContract())
const text = await format(json, { parser: 'json', filepath: out })
if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = JSON.stringify(JSON.parse(readFileSync(out, 'utf8')))
  } catch {
    /* missing */
  }
  if (current !== json) {
    console.error(
      'contracts/lx-widgets.schema.json is out of date: npm run contracts:widgets',
    )
    process.exit(1)
  }
  console.log('lx-widgets contract is current')
} else {
  writeFileSync(out, text)
  console.log(`wrote ${out}`)
}
