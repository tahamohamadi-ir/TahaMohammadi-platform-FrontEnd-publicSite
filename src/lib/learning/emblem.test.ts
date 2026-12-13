import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { courseCover, courseEmblem } from './emblem'

describe('education artwork', () => {
  it('ships both themed covers for each authored slug and preserves the fallback', () => {
    expect(courseCover('new-topic')).toBeUndefined()
    expect(courseCover('education')).toBeUndefined()
    for (const slug of [
      'mathematical-prerequisites',
      'elementary-linear-algebra',
      'calculus',
      'discrete-mathematics',
      'mathematical-optimization',
      'statistics-and-probability',
      'information-theory',
      'numerical-methods',
      'cognitive-neuroscience',
      'english-language',
    ]) {
      const base = courseCover(slug)
      expect(base).toBe('/course-art/' + slug)
      for (const theme of ['light', 'dark'])
        expect(existsSync('public' + base + '-' + theme + '.webp')).toBe(true)
    }
  })
  it.each([
    ['mathematical-prerequisites', 'foundations'],
    ['numerical-methods', 'numerical'],
    ['mathematical-optimization', 'optimization'],
    ['information-theory', 'coding'],
    ['discrete-mathematics', 'network'],
    ['education', 'education'],
    ['calculus', 'calculus'],
    ['statistics-and-probability', 'statistics'],
    ['elementary-linear-algebra', 'algebra'],
    ['english-language', 'language'],
    ['cognitive-neuroscience', 'neuro'],
    ['new-topic', 'general'],
  ])(
    'uses the slug of %s rather than a locale-dependent label',
    (slug, subject) => {
      const fa = courseEmblem(slug, 'درس', '')
      const en = courseEmblem(slug, 'Course', '')
      expect(fa).toBe(en)
      expect(en).toContain(`data-subject="${subject}"`)
      expect(en).toContain('aria-hidden="true"')
    },
  )

  it('escapes a supplied accessible label', () => {
    expect(courseEmblem('calculus', '', '<"area" & slope>')).toContain(
      'aria-label="&lt;&quot;area&quot; &amp; slope>"',
    )
  })
})
