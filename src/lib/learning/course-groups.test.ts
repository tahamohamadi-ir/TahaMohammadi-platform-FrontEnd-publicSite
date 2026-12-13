import { describe, expect, it } from 'vitest'
import {
  studyOrder,
  studyMinutes,
  chapterParts,
  groupCourses,
  subjectFilters,
} from './course-groups'

const slugs = (items: { slug?: string | null }[]) => items.map((i) => i.slug)

describe('groupCourses', () => {
  it.each(['fa', 'en'] as const)(
    'maps the authored catalog in %s',
    (locale) => {
      const math = [
        'mathematical-prerequisites',
        'elementary-linear-algebra',
        'calculus',
        'discrete-mathematics',
        'mathematical-optimization',
        'numerical-methods',
        'information-theory',
      ]
      const groups = groupCourses(
        [
          ...math,
          'statistics-and-probability',
          'english-language',
          'cognitive-neuroscience',
        ]
          .reverse()
          .map((slug) => ({ slug })),
        locale,
      )
      expect(groups.map((g) => g.id)).toEqual([
        'math',
        'statistics',
        'cognition',
        'language',
      ])
      expect(slugs(groups[0].courses)).toEqual(math)
    },
  )
  it('groups by subject in reading order and keeps unknown courses', () => {
    const groups = groupCourses(
      [
        'calculus',
        'english-language',
        'brand-new',
        'elementary-linear-algebra',
      ].map((slug) => ({ slug })),
      'en',
    )
    expect(groups.map((g) => g.id)).toEqual(['math', 'language', 'other'])
    expect(slugs(groups[0].courses)).toEqual([
      'elementary-linear-algebra',
      'calculus',
    ])
    expect(slugs(groups[2].courses)).toEqual(['brand-new'])
  })
})

describe('subjectFilters', () => {
  it('merges a subject that appears in two sections', () => {
    const math = (n: number) => ({
      id: 'math',
      title: 'Math',
      courses: Array(n).fill(0),
    })
    const lang = { id: 'language', title: 'Language', courses: [0] }
    expect(
      subjectFilters([{ subjects: [math(2), lang] }, { subjects: [math(1)] }]),
    ).toEqual([
      { id: 'math', title: 'Math', count: 3 },
      { id: 'language', title: 'Language', count: 1 },
    ])
  })
})

describe('chapterParts', () => {
  const chapters = ['ch1', 'ch2', 'ch5', 'ch6', 'ch12'].map((slug) => ({
    slug,
  }))

  it('splits at the listed chapters; later new chapters join the last part', () => {
    const parts = chapterParts('calculus', chapters, 'en')
    expect(parts.map((p) => p.title)).toEqual([
      'Single variable',
      'Multivariable',
    ])
    expect(slugs(parts[1].chapters)).toEqual(['ch5', 'ch6', 'ch12'])
  })

  it('returns one untitled part for a course without parts', () => {
    const parts = chapterParts('cognitive-neuroscience', chapters, 'fa')
    expect(parts).toHaveLength(1)
    expect(parts[0].title).toBe('')
    expect(parts[0].chapters).toHaveLength(5)
  })
})

it('presents the catalog in prerequisite order and preserves unknown records', () => {
  const slugs = [
    'mathematical-prerequisites',
    'elementary-linear-algebra',
    'calculus',
    'discrete-mathematics',
    'statistics-and-probability',
    'mathematical-optimization',
    'numerical-methods',
    'information-theory',
    'cognitive-neuroscience',
    'english-language',
    'future',
  ]
  const courses = slugs.map((slug) => ({ slug })).reverse()
  expect(
    studyOrder(groupCourses(courses, 'fa')).map((item) => item.course.slug),
  ).toEqual(slugs)
})
it('only totals complete published minute data', () => {
  expect(
    studyMinutes([{ lessons: [{ minutes: 25 }, { minutes: 35 }] }], 2),
  ).toBe(60)
  expect(studyMinutes([{ lessons: [{ minutes: null }] }], 1)).toBeNull()
  expect(studyMinutes([{ lessons: [{ minutes: 25 }] }], 2)).toBeNull()
})
