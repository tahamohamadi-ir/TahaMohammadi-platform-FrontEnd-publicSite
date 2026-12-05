/** Abort a production image if any published learning route built as a 404. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.PUBLIC_API_BASE_URL
if (!base)
  throw new Error(
    'Production learning verification requires the public API URL',
  )

async function get(path) {
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await fetch(new URL(path, base), {
        signal: AbortSignal.timeout(30_000),
      })
      if (!result.ok) throw new Error(`${result.status} for ${path}`)
      return await result.json()
    } catch (error) {
      if (attempt === 1) throw error
      await new Promise((resolve) => setTimeout(resolve, 600))
    }
  }
}

function slug(value) {
  if (typeof value !== 'string' || !/^[\p{L}\p{M}\p{N}-]+$/u.test(value))
    throw new Error(`Invalid CMS slug: ${value}`)
  return value
}

const missing = []
let checked = 0
async function page(path, marker) {
  checked++
  const file = join('dist', ...path.split('/'), 'index.html')
  const body = await readFile(file, 'utf8').catch((err) => {
    if (err.code !== 'ENOENT') throw err
    return ''
  })
  if (!marker.test(body) || body.includes('id="content-state-title-404"')) {
    missing.push(path)
  }
}

for (const locale of ['fa', 'en']) {
  const courses = new Map()
  for (let n = 1; ; n++) {
    const data = await get(`/api/courses/${locale}?page_size=100&page=${n}`)
    if (
      !Array.isArray(data.items) ||
      !Number.isInteger(data.count) ||
      data.count <= 0
    )
      throw new Error(`No published courses returned for ${locale}`)
    const before = courses.size
    for (const course of data.items) {
      if (course.locale !== locale)
        throw new Error(`CMS returned a course outside ${locale}`)
      courses.set(slug(course.slug), course)
    }
    if (courses.size >= data.count) break
    if (courses.size === before)
      throw new Error(`Incomplete CMS course listing for ${locale}`)
  }
  for (const [courseSlug, course] of courses) {
    const prefix = `${locale}/education/${courseSlug}`
    await page(prefix, /<h1\b/i)
    const lessons = await get(
      `/api/v1/lessons/${locale}?course=${encodeURIComponent(courseSlug)}`,
    )
    if (!Array.isArray(lessons.items) || lessons.count !== lessons.items.length)
      throw new Error(`Incomplete CMS lesson listing for ${prefix}`)
    if (course.course_kind === 'study' && !lessons.items.length)
      throw new Error(`No published lessons returned for ${prefix}`)
    for (const lesson of lessons.items) {
      if (lesson.locale !== locale || lesson.courseSlug !== courseSlug)
        throw new Error(`CMS lesson identity mismatch for ${prefix}`)
      await page(
        `${prefix}/lessons/${slug(lesson.slug)}`,
        /<h1[^>]*class="lx-title"/i,
      )
    }
  }
}
if (missing.length) {
  throw new Error(
    `${missing.length}/${checked} published learning pages are missing or invalid: ${missing.slice(0, 15).join(', ')}`,
  )
}
console.log(
  `Verified ${checked} published course and lesson pages before packaging.`,
)
