/**
 * Build-time course loader (Learning v2 phase 5): every lesson of a course
 * compiled once and shared by the course home, review, print and exam views.
 */
import {
  getLessonDetail,
  getLessonsBulk,
  type LessonDetailOut,
} from '../lessons-content'
import { localePath, type Locale } from '../navigation'
import {
  getCourseDetail,
  listCourses,
  type CourseDetailOut,
} from '../teaching-content'
import { learningCopy } from './learning-copy'
import { compileLmd, type CardSpec, type LmdStep, type QuizSpec } from './lmd'

export interface CompiledLesson {
  plotPreviewSvg?: string
  introHtml: string
  steps: LmdStep[]
  quizzes: QuizSpec[]
  cards: CardSpec[]
}

export interface GlossaryEntry {
  slug: string
  term: string
  definition: string
}

export function courseGlossary(
  course: CourseDetailOut | null | undefined,
): GlossaryEntry[] {
  return ((course?.glossary ?? []) as GlossaryEntry[]).filter(
    (g) => g && g.slug && g.term,
  )
}

/** Compile every `lesson_text` block of a lesson into one step list. */
export function compileLesson(
  lesson: LessonDetailOut,
  locale: Locale,
  course?: CourseDetailOut | null,
): CompiledLesson {
  const educationHref = localePath(locale, 'education')
  const blocks = (lesson.story?.sections ?? []).flatMap((s) => s.blocks ?? [])
  const glossary = Object.fromEntries(
    courseGlossary(course).map((g) => [
      g.slug,
      { term: g.term, definition: g.definition },
    ]),
  )
  const out: CompiledLesson = {
    introHtml: '',
    steps: [],
    quizzes: [],
    cards: [],
  }
  for (const block of blocks) {
    if (block.blockType !== 'lesson_text') continue
    const lmd = block.settings?.lmd
    if (typeof lmd !== 'string') continue
    const res = compileLmd(lmd, {
      locale,
      glossaryHref: `${educationHref}${lesson.courseSlug}/glossary/`,
      glossary,
      media: (block.settings?.media ?? {}) as Record<
        string,
        { url: string; alt?: string }
      >,
    })
    for (const issue of res.issues)
      console.warn(
        `[lmd] ${lesson.courseSlug}/${lesson.slug} line ${issue.line}: ${issue.code}: ${issue.message}`,
      )
    out.introHtml += res.introHtml
    out.plotPreviewSvg ??= res.plotPreviewSvg
    out.steps = out.steps.concat(
      res.steps.map((s, i) => ({
        ...s,
        id: `step-${out.steps.length + i + 1}`,
      })),
    )
    out.quizzes.push(...res.quizzes)
    out.cards.push(...res.cards)
  }
  return out
}

export interface CourseLesson {
  chapterSlug: string
  chapterTitle: string
  chapterPosition: number
  slug: string
  title: string
  kind: string
  number: string
  detail: LessonDetailOut | null
  compiled: CompiledLesson
}

const cache = new Map<string, Promise<CourseLesson[]>>()

/** All lessons of a course in reading order; memoised for the whole build. */
export function loadCourseLessons(
  locale: Locale,
  course: CourseDetailOut,
): Promise<CourseLesson[]> {
  const key = `${locale}/${course.slug}`
  let hit = cache.get(key)
  if (!hit) {
    hit = (async () => {
      await learningCopy(locale) // the compiler reads the CMS text too
      // Wave 2B: fetch all visible lessons for the course in one request,
      // falling back seamlessly to per-lesson fetches on older backends.
      const bulkMap = await getLessonsBulk(locale, course.slug)
      const out: CourseLesson[] = []
      for (const ch of course.chapters ?? []) {
        for (const l of ch.lessons ?? []) {
          let detail = bulkMap?.get(l.slug) ?? null
          if (!detail && !bulkMap) {
            detail = await getLessonDetail(locale, course.slug, l.slug)
            for (let i = 0; !detail && i < 2; i++)
              detail = await getLessonDetail(locale, course.slug, l.slug)
          }
          out.push({
            chapterSlug: ch.slug,
            chapterTitle: ch.title,
            chapterPosition: ch.position,
            slug: l.slug,
            title: l.title,
            kind: l.lessonKind ?? 'lesson',
            number: ch.slug
              ? `${ch.position}.${l.position + 1}`
              : String(l.position + 1),
            detail,
            compiled: detail
              ? compileLesson(detail, locale, course)
              : { introHtml: '', steps: [], quizzes: [], cards: [] },
          })
        }
      }
      return out
    })()
    cache.set(key, hit)
  }
  return hit
}

/** Course slugs that have chapters (learning courses) for one locale. */
export async function listLearningCourses(
  locale: Locale,
): Promise<CourseDetailOut[]> {
  const out: CourseDetailOut[] = []
  for (const c of await listCourses(locale)) {
    const detail = await getCourseDetail(locale, c.slug)
    if (detail?.chapters?.length) out.push(detail)
  }
  return out
}

export async function courseInOtherLocale(
  locale: Locale,
  slug: string,
): Promise<boolean> {
  const other: Locale = locale === 'fa' ? 'en' : 'fa'
  return (await listCourses(other)).some((c) => c.slug === slug)
}
