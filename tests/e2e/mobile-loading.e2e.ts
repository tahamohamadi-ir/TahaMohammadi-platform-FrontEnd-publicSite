import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'

test.use({
  viewport: { width: 360, height: 800 },
  hasTouch: true,
  isMobile: true,
})

test('@performance distant course covers wait for scrolling without shifting cards', async ({
  page,
}) => {
  const css = readFileSync('src/styles/learning.css', 'utf8')
  const requested: string[] = []
  await page.route('https://covers.test/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body:
          `<style>${css}</style>` +
          Array.from(
            { length: 40 },
            (_, i) =>
              `<article class="lx-ccard"><div class="lx-ccard__media"><span style="display:block;height:100%;background-image:url(/${i}.svg)"></span></div></article>`,
          ).join(''),
      })
    requested.push(path)
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    })
  })
  await page.goto('https://covers.test/')
  await expect.poll(() => requested.includes('/0.svg')).toBe(true)
  expect(requested).not.toContain('/39.svg')
  const last = page.locator('.lx-ccard__media').last()
  const height = await last.evaluate((el) => el.clientHeight)
  expect(height).toBeGreaterThan(150)
  await last.scrollIntoViewIfNeeded()
  await expect.poll(() => requested.includes('/39.svg')).toBe(true)
  expect(await last.evaluate((el) => el.clientHeight)).toBe(height)
})

test('@a11y mobile account links have at least 24px touch height', async ({
  page,
}) => {
  const css = readFileSync('src/styles/account.css', 'utf8')
  await page.setContent(
    `<style>:root{--text-sm:14px}${css}</style><p class="ac__links"><a href="/register/">Create account</a> · <a href="/reset/">Forgot password</a></p>`,
  )
  for (const link of await page.getByRole('link').all())
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24)
})
