#!/usr/bin/env node
/**
 * Phase 0 network-resilience budget for the built site (`dist/`).
 *
 * Measured 2026-11-09 from Iran without a proxy: any single response above
 * ~58 KB stalled and never completed, and a stalled response took the other
 * requests on its connection down with it (unstyled page, 58 s load). So the
 * hard rule is per response, not per page: everything a page can request —
 * the HTML itself, stylesheets, scripts and every module they import
 * (static or dynamic), preloads, and every image candidate an evergreen
 * browser may pick (all src/srcset candidates; for <picture>, the first
 * <source>) — must be at most MAX_RESPONSE_BYTES on the wire. Text is
 * measured Brotli-compressed (the edge serves br); binary formats as stored.
 *
 * Exemptions live in scripts/budget-exemptions.json; each names a file
 * pattern, the pages it may appear on, and why. They are debt, not policy.
 *
 * Usage: node scripts/check-budget.mjs [distDir]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'

export const MAX_RESPONSE_BYTES = 45 * 1024

const TEXT_EXTENSIONS = new Set([
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.svg',
  '.json',
  '.txt',
  '.xml',
])

export function wireBytes(filePath) {
  const data = readFileSync(filePath)
  if (!TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase())) {
    return data.length
  }
  return brotliCompressSync(data, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length
}

function listHtml(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listHtml(full))
    else if (entry.name.endsWith('.html')) out.push(full)
  }
  return out
}

function attrValues(html, pattern) {
  return [...html.matchAll(pattern)].map((m) => m[1])
}

/** Same-origin URLs a page references directly. */
export function htmlReferences(html) {
  const refs = new Set()
  const add = (url) => {
    if (!url || /^(?:[a-z]+:|\/\/|#)/i.test(url)) return
    refs.add(url.split(/[?#]/)[0])
  }
  // An evergreen (AVIF-capable) browser fetches only the first <source> of a
  // <picture>; later sources and the <img> fallback serve older engines.
  const withoutPictures = html.replace(
    /<picture\b[^>]*>([\s\S]*?)<\/picture>/gi,
    (_, inner) => inner.match(/<source\b[^>]*>/i)?.[0] ?? '',
  )
  for (const tag of withoutPictures.match(
    /<(?:link|script|img|source)\b[^>]*>/gi,
  ) ?? []) {
    if (/^<link\b/i.test(tag)) {
      const rel = tag.match(/\brel="([^"]*)"/i)?.[1] ?? ''
      if (!/\b(?:stylesheet|preload|modulepreload|icon)\b/i.test(rel)) continue
      add(tag.match(/\bhref="([^"]*)"/i)?.[1])
    } else {
      add(tag.match(/\bsrc="([^"]*)"/i)?.[1])
    }
    for (const srcset of attrValues(tag, /\bsrcset="([^"]*)"/gi)) {
      for (const candidate of srcset.split(',')) {
        add(candidate.trim().split(/\s+/)[0])
      }
    }
  }
  return [...refs]
}

/** Modules a JS chunk can pull in (static, dynamic and Vite preload maps). */
export function jsReferences(source) {
  const refs = new Set()
  const patterns = [
    /\bimport\s*(?:[^'"()]*?from\s*)?["']([^"']+\.m?js)["']/g,
    /\bimport\(\s*["']([^"']+\.m?js)["']\s*\)/g,
    /["']((?:\.{1,2}\/|\/)?_astro\/[^"']+\.m?js)["']/g,
  ]
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) refs.add(match[1])
  }
  return [...refs]
}

function resolveRef(distRoot, fromFile, ref) {
  if (ref.startsWith('/')) return path.join(distRoot, ref)
  if (ref.startsWith('_astro/')) return path.join(distRoot, ref)
  return path.resolve(path.dirname(fromFile), ref)
}

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${escaped.replace(/\*/g, '[^/]*')}$`)
}

export function loadExemptions(file) {
  if (!file || !existsSync(file)) return []
  return JSON.parse(readFileSync(file, 'utf8')).exemptions.map((entry) => ({
    ...entry,
    pattern: globToRegExp(entry.file),
  }))
}

function isExempt(exemptions, file, page) {
  return exemptions.some(
    (entry) => entry.pattern.test(file) && entry.pages.includes(page),
  )
}

export function analyzeDist(
  distRoot,
  maxBytes = MAX_RESPONSE_BYTES,
  exemptions = [],
) {
  const sizes = new Map()
  const sizeOf = (file) => {
    if (!sizes.has(file)) sizes.set(file, wireBytes(file))
    return sizes.get(file)
  }
  const violations = new Map()
  const missing = new Set()
  const pages = []

  for (const page of listHtml(distRoot)) {
    const html = readFileSync(page, 'utf8')
    const seen = new Set([page])
    const queue = htmlReferences(html).map((ref) =>
      resolveRef(distRoot, page, ref),
    )
    while (queue.length) {
      const file = queue.shift()
      if (seen.has(file)) continue
      seen.add(file)
      if (!existsSync(file) || !statSync(file).isFile()) {
        missing.add(path.relative(distRoot, file))
        continue
      }
      if (/\.m?js$/.test(file)) {
        for (const ref of jsReferences(readFileSync(file, 'utf8'))) {
          queue.push(resolveRef(distRoot, file, ref))
        }
      }
    }
    let total = 0
    for (const file of seen) {
      if (!existsSync(file)) continue
      const bytes = sizeOf(file)
      total += bytes
      if (bytes > maxBytes) {
        const key = path.relative(distRoot, file).split(path.sep).join('/')
        const pageKey = path.relative(distRoot, page).split(path.sep).join('/')
        if (isExempt(exemptions, key, pageKey)) continue
        if (!violations.has(key)) violations.set(key, { bytes, pages: [] })
        violations.get(key).pages.push(pageKey)
      }
    }
    pages.push({
      page: path.relative(distRoot, page).split(path.sep).join('/'),
      total,
    })
  }
  return {
    violations: [...violations].map(([file, v]) => ({ file, ...v })),
    missing: [...missing],
    pages,
  }
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const distRoot = path.resolve(process.argv[2] ?? path.join(root, 'dist'))
  if (!existsSync(distRoot)) {
    console.error(`FAIL: ${distRoot} does not exist — run the build first`)
    process.exit(1)
  }
  const exemptions = loadExemptions(
    path.join(root, 'scripts', 'budget-exemptions.json'),
  )
  const { violations, pages } = analyzeDist(
    distRoot,
    MAX_RESPONSE_BYTES,
    exemptions,
  )
  for (const entry of exemptions) {
    console.log(`Exempt: /${entry.file} on ${entry.pages.join(', ')}`)
  }
  const heaviest = [...pages].sort((a, b) => b.total - a.total).slice(0, 5)
  console.log(
    `Checked ${pages.length} pages; per-response limit ${kb(MAX_RESPONSE_BYTES)}.`,
  )
  console.log('Heaviest pages (sum of every reachable response, wire size):')
  for (const { page, total } of heaviest) console.log(`  ${kb(total)}  ${page}`)
  if (violations.length) {
    console.error(`FAIL: ${violations.length} response(s) over the limit:`)
    for (const { file, bytes, pages: on } of violations) {
      const where =
        on.length > 3 ? `${on.slice(0, 3).join(', ')} …` : on.join(', ')
      console.error(
        `  ${kb(bytes)}  /${file}  (${on.length} page(s): ${where})`,
      )
    }
    process.exit(1)
  }
  console.log('PASS: every reachable response is within budget.')
}
