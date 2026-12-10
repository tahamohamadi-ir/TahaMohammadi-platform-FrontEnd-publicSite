import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { createIndex } from 'pagefind'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { indexLocale } from './pagefind.mjs'

let dist = ''

async function page(relative: string, lang: string, text: string) {
  const file = path.join(dist, relative)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(
    file,
    `<!doctype html><html lang="${lang}"><head><title>${text}</title></head><body><main data-pagefind-body><h1>${text}</h1><p>${text}</p></main></body></html>`,
  )
}

beforeEach(async () => {
  dist = await mkdtemp(path.join(tmpdir(), 'pagefind-'))
})

afterEach(async () => {
  await rm(dist, { recursive: true, force: true })
})

describe('indexLocale', () => {
  it('indexes every HTML page of one locale and nothing else', async () => {
    await page('en/index.html', 'en', 'Home')
    for (let i = 0; i < 20; i += 1) {
      await page(`en/education/c/lessons/l${i}/index.html`, 'en', `Lesson ${i}`)
    }
    await page('fa/index.html', 'fa', 'خانه')
    await writeFile(path.join(dist, 'en', 'figure.svg'), '<svg></svg>')

    const result = await indexLocale(createIndex, dist, 'en')

    expect(result).toEqual({ errors: [], pageCount: 21 })
    const bundle = path.join(dist, 'pagefind', 'en')
    expect(existsSync(path.join(bundle, 'pagefind.js'))).toBe(true)
    expect(await readdir(path.join(bundle, 'fragment'))).toHaveLength(21)
  })

  it('reports a locale without pages instead of writing an empty index', async () => {
    const result = await indexLocale(createIndex, dist, 'en')
    expect(result.pageCount).toBe(0)
    expect(result.errors).toHaveLength(1)
    expect(existsSync(path.join(dist, 'pagefind', 'en'))).toBe(false)
  })
})
