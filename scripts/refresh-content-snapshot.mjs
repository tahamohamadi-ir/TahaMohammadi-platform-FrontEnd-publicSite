#!/usr/bin/env node
/**
 * Saves the public API responses the site needs into content-snapshot/, so a
 * build still has real content when the API is slow or unreachable.
 *
 *   PUBLIC_API_BASE_URL=https://tahamohamadi.ir npm run snapshot:refresh
 *
 * Only published, public responses are saved. Failed paths are listed at the
 * end and never abort the run. File names must match snapshotFileName() in
 * src/lib/api/public-fetch.ts.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const base = (process.env.PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '')
if (!base) {
  console.error('Set PUBLIC_API_BASE_URL to the API origin first.')
  process.exit(1)
}

const outDir = join(process.cwd(), 'content-snapshot')
const TIMEOUT_MS = 10_000

const fileName = (path) =>
  path
    .replace(/^\/+/, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .replace(/\//g, '__') + '.json'

async function get(path, attempt = 1) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(base + path, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, status: response.status }
    return { ok: true, data: await response.json() }
  } catch (error) {
    if (attempt < 3) return get(path, attempt + 1)
    return { ok: false, status: String(error?.name ?? error) }
  } finally {
    clearTimeout(timer)
  }
}

const saved = []
const failed = []

async function save(path) {
  const result = await get(path)
  if (!result.ok) {
    failed.push(`${path} (${result.status})`)
    return null
  }
  await writeFile(
    join(outDir, fileName(path)),
    JSON.stringify(result.data, null, 2) + '\n',
    'utf8',
  )
  saved.push(path)
  return result.data
}

/** Lists whose items each have their own detail endpoint: [listPath, detailPrefix]. */
const FAMILIES = [
  ['articles', '/api/articles'],
  ['projects', '/api/projects'],
  ['research/topics', '/api/research/topics'],
  ['research/statements', '/api/research/statements'],
  ['publications', '/api/publications'],
  ['books', '/api/books'],
  ['talks', '/api/talks'],
  ['downloads', '/api/downloads'],
  ['courses', '/api/courses'],
  ['creative-works', '/api/creative-works'],
  ['v1/collections', '/api/v1/collections'],
  ['landings', '/api/landings'],
]
const LISTS = ['series', 'tags', 'profiles', 'teaching']

await mkdir(outDir, { recursive: true })
await save('/api/site')
for (const locale of ['en', 'fa']) {
  await save(`/api/v1/site/${locale}`)
  await save(`/api/v1/site/${locale}/journey`)
  await save(`/api/home-composition/${locale}`)
  for (const name of LISTS) await save(`/api/${name}/${locale}`)
  for (const [list, prefix] of FAMILIES) {
    const items = await save(`/api/${list}/${locale}`)
    const rows = Array.isArray(items)
      ? items
      : Array.isArray(items?.items)
        ? items.items
        : []
    for (const item of rows) {
      if (item?.slug) await save(`${prefix}/${locale}/${item.slug}`)
    }
  }
  const pages = await save(`/api/v1/pages/${locale}`)
  for (const page of Array.isArray(pages) ? pages : []) {
    await save(`/api/v1/pages/${locale}/${page.slug}`)
  }
}

console.log(`Saved ${saved.length} responses to content-snapshot/.`)
if (failed.length) {
  console.log(
    `Not saved (${failed.length}), usually because the family is empty or not deployed:`,
  )
  for (const line of failed) console.log('  ' + line)
}
