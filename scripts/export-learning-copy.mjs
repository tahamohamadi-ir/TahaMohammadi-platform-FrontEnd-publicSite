// Write contracts/learning-copy.json: the default learning interface text as
// managed-copy keys (`learning.<key>`) for the backend seed (B2-01). The site
// keeps strings.ts as the defaults; the CMS values override them at build.
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format } from 'prettier'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { learningStrings } = await import('../src/lib/learning/strings.ts')
const out = {}
for (const locale of ['en', 'fa'])
  out[locale] = Object.fromEntries(
    Object.entries(learningStrings[locale]).map(([k, v]) => [
      `learning.${k}`,
      v,
    ]),
  )
const path = join(root, 'contracts/learning-copy.json')
writeFileSync(path, await format(JSON.stringify(out), { parser: 'json' }))
console.log(`wrote ${path}: ${Object.keys(out.en).length} keys per locale`)
