#!/usr/bin/env node
/**
 * Runs axe (WCAG 2.2 AA) against an already-served build, in both themes and at
 * desktop and phone width, and prints a compact violation list.
 *
 *   npm run build   (PUBLIC_CONTENT_SOURCE=snapshot)
 *   node scripts/serve-dist.mjs --port 4331 &
 *   node scripts/axe-local.mjs [baseUrl]
 *
 * Exit code 1 when any violation is found.
 */
import AxeBuilder from '@axe-core/playwright'
import { chromium } from '@playwright/test'

const base = (process.argv[2] ?? 'http://localhost:4331').replace(/\/+$/, '')
const routes = [
  '/en/',
  '/fa/',
  '/en/about/',
  '/fa/about/',
  '/en/contact/',
  '/en/projects/',
  '/en/projects/pars-sql-vtd-edge/',
  '/en/research/',
  '/en/blog/',
  '/en/gallery/',
  '/en/education/',
  '/en/cv/',
  '/en/search/',
]
const viewports = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 375, height: 812 },
]
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const browser = await chromium.launch()
let total = 0
const summary = new Map()

for (const vp of viewports) {
  for (const scheme of ['dark', 'light']) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: scheme,
      reducedMotion: 'reduce',
    })
    for (const route of routes) {
      const page = await context.newPage()
      const response = await page.goto(base + route, { waitUntil: 'load' })
      if (!response?.ok()) {
        console.log(`SKIP ${route} (${response?.status()})`)
        await page.close()
        continue
      }
      await page.evaluate((s) => {
        document.documentElement.setAttribute('data-theme', s)
      }, scheme)
      await page.waitForTimeout(400)
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
      for (const v of results.violations) {
        total += v.nodes.length
        const key = `${v.id} [${v.impact}]`
        const entry = summary.get(key) ?? { help: v.help, hits: [] }
        for (const n of v.nodes) {
          entry.hits.push(
            `${vp.name}/${scheme} ${route} ${n.target.join(' ')} :: ${(n.any[0]?.message ?? n.failureSummary ?? '').split('\n')[0]}`,
          )
        }
        summary.set(key, entry)
      }
      await page.close()
    }
    await context.close()
  }
}
await browser.close()

for (const [key, entry] of summary) {
  console.log(`\n${key} — ${entry.help} (${entry.hits.length})`)
  const seen = new Set()
  for (const h of entry.hits) {
    const k = h.replace(/^\S+ \S+ /, '')
    if (seen.has(k)) continue
    seen.add(k)
    if (seen.size <= 8) console.log('  ' + h)
  }
}
console.log(`\nTotal violating nodes: ${total}`)
process.exit(total ? 1 : 0)
