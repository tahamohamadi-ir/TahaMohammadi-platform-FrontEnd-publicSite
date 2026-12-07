import { expect, test, type Page } from '@playwright/test'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { labServer } from '../../scripts/serve-lab.mjs'

/**
 * <lx-pylab> as a lesson shows it: the site compiler's markup, the real widget
 * and styles, and the runner on a second origin.
 */
const LESSON = `## Lab

\`\`\`pylab
id: lab-1
title: "Sum of squares"
timeout: 3
code: |
  total = 0
  for k in range(1, 4):
      total += k * k
  print(total)
output: |
  14
caption: "Predict the result for range(1, 5)."
\`\`\`
`

let lab: Server
let site: Server
let siteUrl = ''
const labRequests: string[] = []

const listen = (server: Server) =>
  new Promise<number>((done) =>
    server.listen(0, '127.0.0.1', () =>
      done((server.address() as AddressInfo).port),
    ),
  )

const bundle = async (
  contents: string,
  define: Record<string, string> = {},
  platform: 'browser' | 'node' = 'browser',
) =>
  (
    await build({
      stdin: { contents, resolveDir: process.cwd(), loader: 'ts' },
      bundle: true,
      write: false,
      format: 'esm',
      platform,
      define,
      // CommonJS dependencies call require(); give the Node build a real one.
      banner:
        platform === 'node'
          ? {
              js: `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(process.cwd() + '/x.js')});`,
            }
          : {},
      logLevel: 'silent',
    })
  ).outputFiles[0].text

test.beforeAll(async () => {
  lab = labServer()
  lab.on('request', (request) => labRequests.push(request.url ?? ''))
  const labUrl = `http://127.0.0.1:${await listen(lab)}`
  const script = await bundle(`import './src/learning/widgets/pylab'`, {
    'import.meta.env.PUBLIC_LAB_ORIGIN': JSON.stringify(labUrl),
  })
  const css = ['tokens', 'learning']
    .map((name) => readFileSync(`src/styles/${name}.css`, 'utf8'))
    .join('\n')
  // Node build: the browser one needs a DOM, and the compiler runs here.
  const compiler = await bundle(
    `export { renderPreview } from './src/learning/bundle/lmd-entry'`,
    {},
    'node',
  )
  const { renderPreview } = await import(
    `data:text/javascript;base64,${Buffer.from(compiler).toString('base64')}`
  )
  site = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://x')
    if (url.pathname === '/widget.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript' })
      return response.end(script)
    }
    const locale = url.searchParams.get('locale') === 'fa' ? 'fa' : 'en'
    const theme = url.searchParams.get('theme') ?? 'light'
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end(
      `<!doctype html><html lang="${locale}" dir="${locale === 'fa' ? 'rtl' : 'ltr'}" data-theme="${theme}">` +
        `<head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}\n` +
        `body{margin:0;padding:16px;background:var(--bg);color:var(--ink)}</style></head><body>` +
        renderPreview(LESSON, { locale }).html +
        `<script type="module" src="/widget.js"></script></body></html>`,
    )
  })
  siteUrl = `http://127.0.0.1:${await listen(site)}`
})

test.afterAll(() => {
  lab.close()
  site.close()
})

const open = (page: Page, query = 'locale=en') =>
  page.goto(`${siteUrl}/?${query}`)

test('asks nothing of the lab before Run', async ({ page }) => {
  labRequests.length = 0
  await open(page)
  await expect(page.getByRole('button', { name: 'Run' })).toBeVisible()
  expect(labRequests).toEqual([])
})

test('edits, runs, times out, resets and recovers', async ({ page }) => {
  await open(page)
  const editor = page.getByRole('textbox', { name: 'Sum of squares' })
  const output = page.getByRole('region', { name: 'Output' })
  const run = page.getByRole('button', { name: 'Run' })

  await run.click()
  await expect(output).toHaveText('14\n', { timeout: 60_000 })
  await expect(page.locator('.lx-pylab__status')).toContainText('Finished')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden()

  await editor.fill('print("<img src=x>")')
  await editor.press('Control+Enter')
  await expect(output).toHaveText('<img src=x>\n')
  await expect(output.locator('img')).toHaveCount(0)

  await editor.fill('while True:\n    pass')
  await run.click()
  await expect(page.locator('.lx-pylab__status')).toHaveText(
    'Time limit reached.',
    { timeout: 30_000 },
  )

  await editor.fill('while True:\n    pass')
  await run.click()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.locator('.lx-pylab__status')).toHaveText('Stopped.')

  await page.getByRole('button', { name: 'Reset code' }).click()
  await expect(editor).toHaveValue(/total \+= k \* k/)
  await run.click()
  await expect(output).toHaveText('14\n', { timeout: 60_000 })
})

for (const [name, query, width] of [
  ['fa-dark', 'locale=fa&theme=dark', 900],
  ['en-light', 'locale=en&theme=light', 900],
  ['fa-mobile', 'locale=fa&theme=light', 375],
] as const)
  test(`layout ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 760 })
    await open(page, query)
    await page.locator('.lx-pylab__ctl button').first().click()
    await expect(page.locator('.lx-pylab__output')).toHaveText('14\n', {
      timeout: 60_000,
    })
    await expect(page.locator('.lx-pylab__editor')).toHaveCSS(
      'direction',
      'ltr',
    )
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true)
    await page.screenshot({ path: info.outputPath(`${name}.png`) })
  })
