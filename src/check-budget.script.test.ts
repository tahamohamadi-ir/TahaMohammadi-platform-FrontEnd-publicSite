import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'

// @ts-expect-error — plain ESM script without type declarations
import {
  analyzeDist,
  htmlReferences,
  jsReferences,
} from '../scripts/check-budget.mjs'

const roots: string[] = []
function dist(files: Record<string, string | Buffer>) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'tm-budget-'))
  roots.push(root)
  for (const [rel, body] of Object.entries(files)) {
    const file = path.join(root, rel)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, body)
  }
  return root
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true })
})

describe('check-budget (Phase 0 per-response budget)', () => {
  it('collects stylesheets, preloads, scripts and the first picture source', () => {
    const refs = htmlReferences(
      `<link rel="stylesheet" href="/_astro/a.css"><link rel="preload" href="/fonts/x.woff2" as="font">
       <link rel="canonical" href="/en/"><script type="module" src="/_astro/b.js"></script>
       <picture><source srcset="/_astro/p.avif 320w, /_astro/q.avif 640w" type="image/avif"><source srcset="/_astro/p.webp 320w" type="image/webp"><img src="/_astro/p.png" srcset="/_astro/p.png 320w"></picture>
       <img src="/_astro/solo.webp" srcset="/_astro/solo.webp 1x, /_astro/solo2.webp 2x">
       <a href="/en/about/">x</a><img src="https://example.org/x.png">`,
    )
    // An evergreen (AVIF-capable) browser takes the first matching <source>
    // of a <picture>; later sources and the <img> fallback are not fetched.
    expect(refs.sort()).toEqual(
      [
        '/_astro/a.css',
        '/_astro/b.js',
        '/_astro/p.avif',
        '/_astro/q.avif',
        '/_astro/solo.webp',
        '/_astro/solo2.webp',
        '/fonts/x.woff2',
      ].sort(),
    )
  })

  it('follows static, dynamic and Vite preload-map imports', () => {
    expect(
      jsReferences(
        `const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["_astro/three.module.js"])))=>i;import{a}from"./dep.js";import("./lazy.js")`,
      ).sort(),
    ).toEqual(['./dep.js', './lazy.js', '_astro/three.module.js'].sort())
  })

  it('flags an over-budget module reachable only through a dynamic import', () => {
    const root = dist({
      'en/index.html': '<script type="module" src="/_astro/entry.js"></script>',
      '_astro/entry.js': 'import("./heavy.js")',
      // Random bytes do not compress, so the wire size stays above 45 KB.
      '_astro/heavy.js': randomBytes(60 * 1024).toString('base64'),
      '_astro/unused.js': randomBytes(60 * 1024).toString('base64'),
    })
    const { violations } = analyzeDist(root)
    expect(violations.map((v: { file: string }) => v.file)).toEqual([
      '_astro/heavy.js',
    ])
  })

  it('honours an exemption only on the pages it names', () => {
    const heavy = randomBytes(60 * 1024).toString('base64')
    const root = dist({
      'en/atlas/index.html':
        '<script type="module" src="/_astro/three.module.ab.js"></script>',
      'en/index.html':
        '<script type="module" src="/_astro/three.module.ab.js"></script>',
      '_astro/three.module.ab.js': heavy,
    })
    const exemptions = [
      {
        file: '_astro/three.module.*.js',
        pages: ['en/atlas/index.html'],
        pattern: /^_astro\/three\.module\.[^/]*\.js$/,
      },
    ]
    const { violations } = analyzeDist(root, 45 * 1024, exemptions)
    expect(violations).toEqual([
      expect.objectContaining({
        file: '_astro/three.module.ab.js',
        pages: ['en/index.html'],
      }),
    ])
  })

  it('passes a page whose every response fits the limit', () => {
    const root = dist({
      'index.html': '<link rel="stylesheet" href="/_astro/a.css">',
      '_astro/a.css': 'body{color:red}'.repeat(2000),
    })
    expect(analyzeDist(root).violations).toEqual([])
  })
})
