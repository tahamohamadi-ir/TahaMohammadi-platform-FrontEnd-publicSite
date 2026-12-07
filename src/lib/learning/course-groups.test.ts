import { describe, expect, it } from 'vitest'
import { chapterParts, groupCourses } from './course-groups'

const slugs = (items: { slug?: string | null }[]) => items.map((i) => i.slug)

describe('groupCourses', () => {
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
