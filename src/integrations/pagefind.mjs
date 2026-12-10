/** @typedef {import('astro').AstroIntegration} AstroIntegration */

import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LOCALES = ['en', 'fa']
const BATCH_SIZE = 8

/**
 * Writes the search index of one locale to `<outDir>/pagefind/<locale>`.
 *
 * Pages are handed to Pagefind one by one instead of through its
 * `addDirectory`: for the same 712 pages that took 66 s, this takes 4 s and
 * gives the same index (on the production server it was 6.5 min per locale).
 *
 * @param {typeof import('pagefind').createIndex} createIndex
 * @param {string} outDir
 * @param {string} locale
 * @returns {Promise<{ errors: string[], pageCount: number }>}
 */
export async function indexLocale(createIndex, outDir, locale) {
  const localeDir = path.join(outDir, locale)
  const entries = existsSync(localeDir)
    ? await readdir(localeDir, { recursive: true })
    : []
  const files = entries.filter((file) => file.endsWith('.html')).sort()
  if (files.length === 0) {
    return { errors: [`No HTML pages in ${localeDir}`], pageCount: 0 }
  }

  const { index, errors: createErrors } = await createIndex({})
  if (!index) return { errors: createErrors, pageCount: 0 }

  try {
    const errors = []
    for (let start = 0; start < files.length; start += BATCH_SIZE) {
      const results = await Promise.all(
        files.slice(start, start + BATCH_SIZE).map(async (file) =>
          index.addHTMLFile({
            sourcePath: path.join(locale, file).split(path.sep).join('/'),
            content: await readFile(path.join(localeDir, file), 'utf8'),
          }),
        ),
      )
      errors.push(...results.flatMap((result) => result.errors))
    }
    if (errors.length) return { errors, pageCount: 0 }

    const { errors: writeErrors } = await index.writeFiles({
      outputPath: path.join(outDir, 'pagefind', locale),
    })
    return { errors: writeErrors, pageCount: files.length }
  } finally {
    await index.deleteIndex()
  }
}

/** @returns {AstroIntegration} */
export default function pagefindIntegration() {
  return {
    name: 'pagefind',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir)
        let createIndex

        try {
          ;({ createIndex } = await import('pagefind'))
        } catch (error) {
          logger.error(
            `Pagefind is not installed: ${error instanceof Error ? error.message : String(error)}`,
          )
          return
        }

        for (const locale of LOCALES) {
          const { errors, pageCount } = await indexLocale(
            createIndex,
            outDir,
            locale,
          )
          if (errors.length) {
            logger.error(`Pagefind failed to index ${locale}`)
            errors.forEach((message) => logger.error(message))
            continue
          }
          logger.info(
            `Pagefind indexed ${pageCount} ${locale} pages into ${path.join(outDir, 'pagefind', locale)}`,
          )
        }
      },
    },
  }
}
