import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import ts from 'typescript'

const css = readFileSync('src/styles/tokens.css', 'utf8')
const journey = ts.transpileModule(
  readFileSync('src/scripts/journey.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText

for (const theme of ['light', 'system', 'dark']) {
  test(`@a11y journey panels and accent contrast in ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
    await page.route('https://journey.test/', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en" ${theme === 'system' ? '' : 'data-theme="' + theme + '"'}><head><title>Journey</title><style>${css}
      body { background:var(--bg);color:var(--accent) }
      .action { background:var(--accent);color:var(--accent-ink) }
      </style></head><body><main><p>Journey</p><button class="action">Continue</button>
      <div data-journey><ol class="jp__stages"><li class="jp-stage" data-label="One">First</li><li class="jp-stage" data-label="Two">Second</li></ol></div></main></body></html>`,
      }),
    )
    await page.goto('https://journey.test/')
    await expect(page.getByRole('listitem')).toHaveCount(2)
    await page.addScriptTag({
      type: 'module',
      content:
        journey + "\ninitJourney(document.querySelector('[data-journey]'))",
    })
    await expect(page.getByRole('tab')).toHaveCount(2)
    const result = await new AxeBuilder({ page })
      .withRules(['list', 'color-contrast'])
      .analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
    await page.getByRole('tab').first().press('ArrowRight')
    await expect(page.getByRole('tabpanel', { name: 'Two' })).toHaveText(
      'Second',
    )
  })
}
