#!/usr/bin/env node
/**
 * Stage 4.3 — staging smoke test for the Hero v2 Home sequence (card §9–§11).
 *
 * Runs against the deployed staging origin (default https://staging.tahamohamadi.ir) and drives the
 * shipped DOM contract: [data-hero-layout="integrated"], [data-hero-sequence] with
 * data-hero-sequence-{progress,frame-count,frame,theme}. Four authored states are verified by reading
 * the opacity stack of the active theme group, so the check describes the real controller, not a
 * re-implementation. Six witnesses are captured; no 84-image matrix, no video.
 *
 *   node scripts/qa-stage4_3-staging-smoke.mjs [--url https://staging.tahamohamadi.ir]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const arg = (flag, fallback) =>
  process.argv.includes(flag)
    ? process.argv[process.argv.indexOf(flag) + 1]
    : fallback
const BASE = arg(
  '--url',
  process.env.STAGING_URL || 'https://staging.tahamohamadi.ir',
).replace(/\/$/, '')
const OUT = path.resolve(
  arg('--out', 'docs/quality/hero-v2-stage4_2/staging-witnesses'),
)
mkdirSync(OUT, { recursive: true })

const MATRIX = [
  {
    name: 'desktop-dark',
    locale: 'en',
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    device: 'desktop',
  },
  {
    name: 'desktop-light',
    locale: 'en',
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    device: 'desktop',
  },
  {
    name: 'mobile-dark',
    locale: 'fa',
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
    device: 'mobile',
  },
  {
    name: 'mobile-light',
    locale: 'fa',
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
    device: 'mobile',
  },
]

const results = []
const heroRequests = []

const readHero = () =>
  document.querySelector('[data-hero-sequence]') &&
  (() => {
    const sequence = document.querySelector('[data-hero-sequence]')
    const theme =
      document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
    const group = sequence.querySelector(
      `[data-hero-sequence-theme="${theme}"]:not([hidden])`,
    )
    const frames = [
      ...(group?.querySelectorAll('[data-hero-sequence-frame]') ?? []),
    ]
    const opacities = frames.map((frame) =>
      Number(getComputedStyle(frame).opacity),
    )
    const top = opacities.indexOf(Math.max(...opacities))
    return {
      progress: Number(sequence.dataset.heroSequenceProgress ?? '0'),
      frameCount: Number(sequence.dataset.heroSequenceFrameCount ?? '0'),
      theme,
      groupVisible: Boolean(group),
      frameIndex: top + 1,
      topOpacity: Number((opacities[top] ?? 0).toFixed(3)),
      visibleFrames: opacities.filter((value) => value > 0.01).length,
      currentSrc: frames[top]?.currentSrc ?? null,
      shellHeight:
        sequence.closest('[class*="shell"]')?.getBoundingClientRect().height ??
        null,
      rect: sequence.getBoundingClientRect().toJSON(),
    }
  })()

async function scanStates(page) {
  // Scan the shell's scroll range and record the four canonical progress points.
  const range = await page.evaluate(() => {
    const sequence = document.querySelector('[data-hero-sequence]')
    const shell = sequence?.closest('[class*="shell"]') ?? sequence
    const top = window.scrollY + shell.getBoundingClientRect().top
    return {
      top,
      height: shell.getBoundingClientRect().height,
      viewport: window.innerHeight,
    }
  })
  const samples = []
  const max = Math.ceil(range.height)
  for (
    let offset = 0;
    offset <= max;
    offset += Math.max(8, Math.floor(max / 48))
  ) {
    await page.evaluate((y) => window.scrollTo(0, y), range.top + offset)
    await page.waitForTimeout(40)
    samples.push(await page.evaluate(readHero))
  }
  const byProgress = {
    start: samples[0],
    end: samples[samples.length - 1],
    max: Math.max(...samples.map((s) => s.progress)),
  }
  const pick = (target) =>
    samples.reduce((best, sample) =>
      Math.abs(sample.progress - target) < Math.abs(best.progress - target)
        ? sample
        : best,
    )
  return {
    samples,
    byProgress,
    states: [0, 1 / 3, 2 / 3, 1].map((target) => pick(target)),
  }
}

const browser = await chromium.launch()
for (const combo of MATRIX) {
  const context = await browser.newContext({
    viewport: combo.viewport,
    colorScheme: combo.colorScheme,
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  const consoleErrors = []
  const requests = []
  page.on('console', (message) => {
    if (message.type() === 'error')
      consoleErrors.push(message.text().slice(0, 200))
  })
  page.on('pageerror', (error) =>
    consoleErrors.push(String(error).slice(0, 200)),
  )
  page.on('request', (request) => {
    const url = request.url()
    if (/hero-v2|candidates\/|\.glb|three|webgl/i.test(url)) requests.push(url)
  })

  const record = {
    combo: combo.name,
    locale: combo.locale,
    url: `${BASE}/${combo.locale}/`,
  }
  try {
    const response = await page.goto(record.url, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    })
    record.httpStatus = response?.status() ?? null
    await page.waitForSelector('[data-hero-sequence]', { timeout: 30_000 })
    const atTop = await page.evaluate(readHero)
    record.firstPaint = {
      themeAttribute: await page.evaluate(
        () => document.documentElement.dataset.theme ?? null,
      ),
      sequenceTheme: atTop.theme,
      frameFamily:
        atTop.currentSrc?.match(/hero-v2-(desktop|mobile)/)?.[1] ?? null,
    }
    record.frameCount = atTop.frameCount
    record.canvasCount = await page
      .locator('[data-hero-layout="integrated"] canvas')
      .count()
    record.overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    record.heroBox = await page.locator('[data-hero-sequence]').boundingBox()
    record.visibleState = atTop

    const scan = await scanStates(page)
    record.progressMax = Number(scan.byProgress.max.toFixed(3))
    record.progressAtTop = Number(scan.byProgress.start.progress.toFixed(3))
    record.states = scan.states.map((state) => ({
      progress: Number(state.progress.toFixed(3)),
      frameIndex: state.frameIndex,
      opacity: state.topOpacity,
      visibleFrames: state.visibleFrames,
      src: state.currentSrc?.split('/').pop() ?? null,
    }))
    record.fourStatesReached =
      record.progressMax > 0.97 &&
      new Set(record.states.map((s) => s.frameIndex)).size === 4

    // State 3 witness + sticky release + CTA usability
    await page.evaluate(
      (y) => window.scrollTo(0, y),
      scan.byProgress.start.rect.top + scan.byProgress.start.rect.height,
    )
    await page.waitForTimeout(120)
    const shellBottom = await page.evaluate(() => {
      const sequence = document.querySelector('[data-hero-sequence]')
      const shell = sequence?.closest('[class*="shell"]') ?? sequence
      return window.scrollY + shell.getBoundingClientRect().bottom
    })
    if (combo.name === 'desktop-dark') {
      await page.screenshot({
        path: path.join(OUT, 'staging-desktop-hero-state3.jpg'),
        type: 'jpeg',
        quality: 82,
      })
    }
    await page.evaluate(
      (y) => window.scrollTo(0, y + Math.round(window.innerHeight * 1.5)),
      shellBottom,
    )
    await page.waitForTimeout(200)
    record.stickyReleased = await page.evaluate(() => {
      const sequence = document.querySelector('[data-hero-sequence]')
      const sticky = sequence?.parentElement ?? sequence
      const rect = sticky.getBoundingClientRect()
      return {
        top: Math.round(rect.top),
        scrolledPast: window.scrollY > 0,
        released: rect.bottom <= 0,
      }
    })
    record.scrollContinues = await page.evaluate(async () => {
      window.scrollTo(0, document.body.scrollHeight)
      await new Promise((resolve) => setTimeout(resolve, 150))
      return window.scrollY > window.innerHeight
    })
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(100)
    record.ctaUsable = await page.evaluate(() => {
      const cta = document.querySelector(
        '.hm-hero__copy a, .hm-hero__copy button',
      )
      if (!cta) return { found: false }
      const rect = cta.getBoundingClientRect()
      const hit = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      )
      return { found: true, hitTestable: cta === hit || cta.contains(hit) }
    })

    await page.screenshot({
      path: path.join(OUT, `staging-${combo.name}-hero.jpg`),
      type: 'jpeg',
      quality: 82,
    })
    record.consoleErrors = consoleErrors
    record.heroRequests = requests.map((url) => url.split('/').pop())
  } catch (error) {
    record.error = String(error).slice(0, 300)
  }
  results.push(record)
  heroRequests.push(...requests)
  await context.close()
}

// Reduced motion (both viewports, one locale each)
for (const reduced of [
  {
    name: 'reduced-desktop',
    locale: 'en',
    viewport: { width: 1440, height: 900 },
  },
  {
    name: 'reduced-mobile',
    locale: 'fa',
    viewport: { width: 390, height: 844 },
  },
]) {
  const context = await browser.newContext({
    viewport: reduced.viewport,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  const record = {
    combo: reduced.name,
    locale: reduced.locale,
    reducedMotion: true,
  }
  try {
    await page.goto(`${BASE}/${reduced.locale}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    })
    await page.waitForSelector('[data-hero-sequence]', { timeout: 30_000 })
    const before = await page.evaluate(readHero)
    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2))
    await page.waitForTimeout(250)
    const after = await page.evaluate(readHero)
    record.progressBefore = Number(before.progress.toFixed(3))
    record.progressAfter = Number(after.progress.toFixed(3))
    record.static = Math.abs(after.progress - before.progress) < 0.001
    record.visibleFrames = after.visibleFrames
    record.oneFrame = after.visibleFrames === 1
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(100)
    await page.screenshot({
      path: path.join(OUT, `staging-${reduced.name}.jpg`),
      type: 'jpeg',
      quality: 82,
    })
  } catch (error) {
    record.error = String(error).slice(0, 300)
  }
  results.push(record)
  await context.close()
}

// About regression (single check)
{
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)))
  const record = { combo: 'about-regression', locale: 'en' }
  try {
    await page.goto(`${BASE}/en/about/`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    })
    await page.waitForTimeout(1500)
    record.graphCanvas = await page.locator('canvas').count()
    record.graphNodes = await page
      .locator('[data-universe-node], .ru-node')
      .count()
    record.errors = errors
  } catch (error) {
    record.error = String(error).slice(0, 300)
  }
  results.push(record)
  await context.close()
}

// Network sanity (§10)
const network = {
  heroRequestCount: heroRequests.length,
  avif: heroRequests.filter((url) => url.includes('.avif')).length,
  png: heroRequests.filter((url) => url.includes('.png')).length,
  candidateAssets: heroRequests.filter((url) => url.includes('candidates/'))
    .length,
  canvasOrWebgl: heroRequests.filter((url) => /\.glb|three|webgl/i.test(url))
    .length,
  families: [
    ...new Set(
      heroRequests
        .map((url) => url.match(/hero-v2-(desktop|mobile)/)?.[1])
        .filter(Boolean),
    ),
  ],
}

await browser.close()
const report = {
  base: BASE,
  generatedFor: 'stage-4.3-staging-smoke',
  results,
  network,
}
writeFileSync(
  path.join(OUT, 'staging-smoke.json'),
  `${JSON.stringify(report, null, 2)}\n`,
)
for (const record of results) {
  console.log(JSON.stringify(record))
}
console.log(`NETWORK ${JSON.stringify(network)}`)
console.log(`OUT ${OUT}`)
