/**
 * How the education pages group things: courses into subjects, and the chapters
 * of a long course into parts. The API carries neither, so both live here.
 * A course that is not listed lands in "other"; a course without parts shows its
 * chapters as one list.
 */

type Locale = 'fa' | 'en'
type Label = Record<Locale, string>

const CATEGORIES: { id: string; title: Label; slugs: string[] }[] = [
  {
    id: 'math',
    title: { fa: 'ریاضیات', en: 'Mathematics' },
    // Order is the suggested reading order.
    slugs: [
      'mathematical-prerequisites',
      'elementary-linear-algebra',
      'calculus',
      'discrete-mathematics',
      'mathematical-optimization',
      'numerical-methods',
      'information-theory',
    ],
  },
  {
    id: 'statistics',
    title: { fa: 'آمار و احتمال', en: 'Statistics and probability' },
    slugs: ['statistics-and-probability'],
  },
  {
    id: 'cognition',
    title: {
      fa: 'علوم شناختی و علوم اعصاب',
      en: 'Cognitive science and neuroscience',
    },
    slugs: ['cognitive-neuroscience'],
  },
  {
    id: 'language',
    title: { fa: 'زبان', en: 'Language' },
    slugs: ['english-language'],
  },
]

const OTHER: Label = { fa: 'موضوع‌های دیگر', en: 'Other subjects' }

export function groupCourses<T extends { slug: string }>(
  courses: T[],
  locale: Locale,
): { id: string; title: string; courses: T[] }[] {
  const listed = new Set(CATEGORIES.flatMap((c) => c.slugs))
  return [
    ...CATEGORIES.map((c) => ({
      id: c.id,
      title: c.title[locale],
      courses: c.slugs.flatMap((slug) =>
        courses.filter((course) => course.slug === slug),
      ),
    })),
    {
      id: 'other',
      title: OTHER[locale],
      courses: courses.filter((course) => !listed.has(course.slug)),
    },
  ].filter((group) => group.courses.length)
}

/**
 * One filter per subject across the course sections, in first-seen order, with
 * how many courses it holds. A subject can appear in more than one section.
 */
export function subjectFilters(
  groups: { subjects: { id: string; title: string; courses: unknown[] }[] }[],
): { id: string; title: string; count: number }[] {
  const out = new Map<string, { id: string; title: string; count: number }>()
  for (const subject of groups.flatMap((g) => g.subjects)) {
    const seen = out.get(subject.id)
    if (seen) seen.count += subject.courses.length
    else
      out.set(subject.id, {
        id: subject.id,
        title: subject.title,
        count: subject.courses.length,
      })
  }
  return [...out.values()]
}

/** Each part starts at the chapter `from` and runs to the next part. */
const PARTS: Record<string, { from: string; title: Label }[]> = {
  'elementary-linear-algebra': [
    { from: 'ch0', title: { fa: 'مسیر اصلی', en: 'Core path' } },
    {
      from: 'supp-prerequisites',
      title: { fa: 'فصل‌های تکمیلی', en: 'Supplements' },
    },
    {
      from: 'ai-linear-algebra',
      title: { fa: 'کاربرد در هوش مصنوعی', en: 'Applications to AI' },
    },
  ],
  calculus: [
    { from: 'ch1', title: { fa: 'تک‌متغیره', en: 'Single variable' } },
    { from: 'ch5', title: { fa: 'چندمتغیره', en: 'Multivariable' } },
    { from: 'ch7', title: { fa: 'فصل‌های تکمیلی', en: 'Supplements' } },
    { from: 'ch11', title: { fa: 'مرور و ارزیابی', en: 'Review' } },
  ],
  'discrete-mathematics': [
    { from: 'ch1', title: { fa: 'پایه‌ها', en: 'Foundations' } },
    {
      from: 'ch5',
      title: { fa: 'شمارش و ساختارها', en: 'Counting and structures' },
    },
    {
      from: 'ch8',
      title: { fa: 'الگوریتم و احتمال', en: 'Algorithms and probability' },
    },
    { from: 'ch10', title: { fa: 'مرور و پروژه', en: 'Review and projects' } },
  ],
  'statistics-and-probability': [
    { from: 'ch1', title: { fa: 'مسیر اصلی', en: 'Core path' } },
    { from: 'ch8', title: { fa: 'فصل‌های تکمیلی', en: 'Supplements' } },
    {
      from: 'ch11',
      title: {
        fa: 'استنباط پیشرفته و کاربرد',
        en: 'Advanced inference and applications',
      },
    },
    {
      from: 'ch16',
      title: { fa: 'آزمایشگاه نرم‌افزار', en: 'Software labs' },
    },
  ],
}

export function chapterParts<T extends { slug?: string | null }>(
  courseSlug: string,
  chapters: T[],
  locale: Locale,
): { title: string; chapters: T[] }[] {
  const starts = new Map(
    (PARTS[courseSlug] ?? []).map((p) => [p.from, p.title[locale]]),
  )
  const parts: { title: string; chapters: T[] }[] = []
  for (const chapter of chapters) {
    const title = starts.get(chapter.slug ?? '')
    if (title !== undefined || !parts.length)
      parts.push({ title: title ?? '', chapters: [] })
    parts[parts.length - 1].chapters.push(chapter)
  }
  return parts
}

// Editorial reading order mirrors the authored catalog. Only explicit edges
// are requirements. Other foundations can be studied in parallel.
const core = ['elementary-linear-algebra', 'calculus']
const path = new Map<string, string[]>([
  ['mathematical-prerequisites', []],
  ['elementary-linear-algebra', []],
  ['calculus', []],
  ['discrete-mathematics', []],
  ['statistics-and-probability', []],
  ['mathematical-optimization', core],
  ['numerical-methods', core],
  ['information-theory', ['statistics-and-probability']],
  ['cognitive-neuroscience', []],
  ['english-language', []],
])

export function studyOrder<T extends { slug: string }>(
  groups: { id: string; title: string; courses: T[] }[],
) {
  const rows = groups.flatMap(({ id, title, courses }) =>
    courses.map((course) => ({
      id,
      title,
      course,
      requires: path.get(course.slug) ?? [],
    })),
  )
  const rank = [...path.keys()]
  const position = (slug: string) =>
    path.has(slug) ? rank.indexOf(slug) : rank.length
  return rows.sort((a, b) => position(a.course.slug) - position(b.course.slug))
}

export function studyMinutes(
  chapters: { lessons?: { minutes?: number | null }[] }[],
  count: number,
) {
  const times = chapters
    .flatMap((ch) => ch.lessons ?? [])
    .map((l) => l.minutes ?? 0)
  return count > 0 &&
    times.length === count &&
    times.every((t) => Number.isFinite(t) && t > 0)
    ? times.reduce((a, b) => a + b, 0)
    : null
}
