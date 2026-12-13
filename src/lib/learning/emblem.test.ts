import { describe, expect, it } from 'vitest'
import { courseEmblem } from './emblem'

describe('education artwork', () => {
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
