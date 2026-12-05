import { describe, expect, it } from 'vitest'

import {
  cardRecords,
  lines,
  paragraphs,
  recordHref,
  safeHref,
  splitAccent,
} from './pages-content'

describe('safeHref', () => {
  it('allows site-relative and http(s) links only', () => {
    expect(safeHref('/en/projects/')).toBe('/en/projects/')
    expect(safeHref('https://example.org/cv.pdf')).toBe(
      'https://example.org/cv.pdf',
    )
    expect(safeHref('javascript:alert(1)')).toBe('')
    expect(safeHref('//evil.example')).toBe('')
    expect(safeHref('')).toBe('')
    expect(safeHref(42)).toBe('')
  })
})

describe('text helpers', () => {
  it('splits lines and paragraphs, dropping blanks', () => {
    expect(lines(' a \n\n b ')).toEqual(['a', 'b'])
    expect(paragraphs('one\ntwo\n\nthree')).toEqual(['one\ntwo', 'three'])
  })
})

describe('cardRecords', () => {
  it('keeps only known families with a title and slug', () => {
    const records = cardRecords([
      { family: 'project', slug: 'a', title: 'A', summary: 's' },
      { family: 'project', slug: '', title: 'No slug' },
      { family: 'mystery', slug: 'x', title: 'X' },
    ])
    expect(records).toHaveLength(1)
    expect(recordHref('en', records[0])).toBe('/en/projects/a/')
  })
})

describe('splitAccent', () => {
  it('splits around a phrase that occurs once', () => {
    expect(splitAccent('Answers you can check.', 'check')).toEqual({
      before: 'Answers you can ',
      accent: 'check',
      after: '.',
    })
  })

  it('ignores a missing or repeated phrase', () => {
    expect(splitAccent('abc', 'zzz')).toBeNull()
    expect(splitAccent('go go', 'go')).toBeNull()
    expect(splitAccent('abc', '')).toBeNull()
  })
})
