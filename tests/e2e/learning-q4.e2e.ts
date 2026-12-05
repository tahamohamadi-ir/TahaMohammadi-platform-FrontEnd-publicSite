import { expect, test, type Page } from '@playwright/test'

/**
 * Learning v2 Q4 (phase 4 acceptance): in a clean browser, read a whole
 * lesson, answer its quizzes, finish it, then check XP, the "First lesson"
 * badge, a streak of 1 and the progress page; export the progress and
 * import it into a second clean browser.
 *
 * Runs against a deployed site: LX_SITE_URL=https://tahamohamadi.ir
 * npx playwright test -c playwright.learning.config.ts
 */
const COURSE = process.env.LX_COURSE ?? 'elementary-linear-algebra'
const LESSON = process.env.LX_LESSON ?? 'number-fields'
const base = `/en/education/${COURSE}`

interface Store {
  lessons: Record<string, { done: boolean; quiz: Record<string, unknown> }>
  game: { xp: number; badges: Record<string, unknown> }
}
const store = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('lx:v2') ?? 'null') as Store | null,
  )

/** Answer every quiz on the page with its own answer key. */
async function answerQuizzes(page: Page): Promise<number> {
  const quizzes = page.locator('lx-quiz')
  const n = await quizzes.count()
  let answered = 0
  for (let i = 0; i < n; i++) {
    const q = quizzes.nth(i)
    const cfg = JSON.parse(
      (await q
        .locator(':scope > script[type="application/json"]')
        .textContent()) ?? '{}',
    ) as { type: string; answer: unknown }
    await q.scrollIntoViewIfNeeded()
    if (cfg.type === 'numeric') {
      await q.locator('.lx-fields input').first().fill(String(cfg.answer))
    } else if (cfg.type === 'mcq' || cfg.type === 'truefalse') {
      const index =
        typeof cfg.answer === 'boolean'
          ? cfg.answer
            ? 0
            : 1
          : Number(cfg.answer)
      await q.locator('.lx-choice input').nth(index).check()
    } else continue
    await q.locator('[data-check]').click()
    await expect(q.locator('.lx-feedback.is-ok')).toBeVisible()
    answered++
  }
  return answered
}

test('Q4: lesson → XP, badge, streak, progress page, export and import', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000)
  await page.goto(`${base}/lessons/${LESSON}/`)
  // Opening the lesson already saves the first step; nothing else yet.
  const start = await store(page)
  expect(start?.lessons[`${COURSE}/${LESSON}`]?.done ?? false).toBe(false)
  expect(Object.keys(start?.game.badges ?? {})).toEqual([])

  // Read the lesson as one page so every quiz is reachable.
  await page.locator('[data-mode="full"]').first().click()
  const answered = await answerQuizzes(page)
  expect(answered).toBeGreaterThan(0)

  await page.locator('[data-finish]').click()
  await expect(page.locator('[data-finished]')).not.toBeEmpty()

  const s = (await store(page))!
  expect(s.lessons[`${COURSE}/${LESSON}`]?.done).toBe(true)
  // 10 per first-try quiz and 30 for the lesson, plus steps.
  expect(s.game.xp).toBeGreaterThanOrEqual(answered * 10 + 30)
  expect(s.game.badges['first-lesson']).toBeTruthy()
  await expect(page.locator('[data-lx-gamebar] [data-g="streak"]')).toHaveText(
    '1',
  )

  // Progress page.
  await page.goto(`/en/education/me/`)
  await expect(page.locator('[data-me="xp"]')).toContainText(String(s.game.xp))
  await expect(page.locator('[data-me="streak"]')).toHaveText(/\b1\b/)
  await expect(
    page.locator('.lx-badge:not(.is-locked)', { hasText: 'First lesson' }),
  ).toBeVisible()

  // Export, then import into a second clean browser.
  const download = page.waitForEvent('download')
  await page.locator('[data-me="export"]').click()
  const file = await (await download).path()

  const other = await browser.newContext()
  const fresh = await other.newPage()
  await fresh.goto(`/en/education/me/`)
  expect((await store(fresh))?.game.xp ?? 0).toBe(0)
  // A good file reloads the page with the imported progress.
  const reloaded = fresh.waitForEvent('load')
  await fresh.locator('[data-me="import"]').setInputFiles(file)
  await reloaded
  const imported = (await store(fresh))!
  expect(imported.game.xp).toBe(s.game.xp)
  expect(imported.lessons[`${COURSE}/${LESSON}`]?.done).toBe(true)
  await expect(fresh.locator('[data-me="xp"]')).toContainText(String(s.game.xp))
  await other.close()
})
