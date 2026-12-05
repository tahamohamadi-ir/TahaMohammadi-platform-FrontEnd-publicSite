/** Chapter x-ray SVG (Learning v2 P5-04), one static file per chapter. */
import type { APIRoute } from 'astro'
import { localeStaticPaths, type Locale } from '../../../../../lib/locale-paths'
import { localePath } from '../../../../../lib/navigation'
import {
  courseGlossary,
  listLearningCourses,
  loadCourseLessons,
} from '../../../../../lib/learning/course-lessons'
import { localNumber } from '../../../../../lib/learning/strings'
import {
  chapterXraySvg,
  hasXray,
  xrayLessons,
} from '../../../../../lib/learning/xray'
import { getCourseDetail } from '../../../../../lib/teaching-content'
import { learningCopy } from '../../../../../lib/learning/learning-copy'

export async function getStaticPaths() {
  return localeStaticPaths(async (locale) => {
    const rows: { courseSlug: string; chapterSlug: string }[] = []
    for (const course of await listLearningCourses(locale)) {
      const lessons = await loadCourseLessons(locale, course)
      for (const ch of course.chapters ?? []) {
        if (!ch.slug) continue
        const x = xrayLessons(lessons, ch.slug, [], '', (l) => l.number)
        if (hasXray(x))
          rows.push({ courseSlug: course.slug, chapterSlug: ch.slug })
      }
    }
    return rows
  })
}

export const GET: APIRoute = async ({ params }) => {
  const locale = params.locale as Locale
  const course = await getCourseDetail(locale, params.courseSlug ?? '')
  if (!course) return new Response(null, { status: 404 })
  const courseHref = `${localePath(locale, 'education')}${course.slug}/`
  const lessons = await loadCourseLessons(locale, course)
  const x = xrayLessons(
    lessons,
    params.chapterSlug ?? '',
    courseGlossary(course),
    courseHref,
    (l) =>
      l.number
        .split('.')
        .map((n) => localNumber(locale, Number(n)))
        .join('.'),
  )
  const svg = chapterXraySvg(
    x,
    locale === 'fa',
    (await learningCopy(locale)).chXray,
    params.chapterSlug,
  )
  return new Response(svg, {
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
  })
}
