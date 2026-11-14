import { describe, expect, it } from 'vitest'

import {
  GLYPH_KINDS,
  cleanStages,
  glyphKindFor,
  glyphMarkup,
} from './journey-glyphs'

describe('glyphKindFor', () => {
  it('walks the five kinds in order and repeats after the fifth', () => {
    expect([0, 1, 2, 3, 4, 5].map(glyphKindFor)).toEqual([
      'plan',
      'frame',
      'wire',
      'nodes',
      'signal',
      'plan',
    ])
  })
})

describe('glyphMarkup', () => {
  it('draws every kind as a decorative svg with drawable strokes', () => {
    for (const kind of GLYPH_KINDS) {
      const svg = glyphMarkup(kind)
      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg).toContain('aria-hidden="true"')
      expect(svg).toContain('pathLength="1"')
    }
  })

  it('is deterministic', () => {
    expect(glyphMarkup('signal')).toBe(glyphMarkup('signal'))
  })
})

describe('cleanStages', () => {
  it('keeps stages with a label, period and title and trims text', () => {
    const stages = cleanStages([
      {
        label: ' Space ',
        period: '2014',
        title: 'Interior',
        carries: ' next ',
      },
      { label: 'No title', period: '2015' },
      null,
    ])
    expect(stages).toHaveLength(1)
    expect(stages[0].label).toBe('Space')
    expect(stages[0].carries).toBe('next')
    expect(stages[0].org).toBe('')
  })

  it('accepts only arrays', () => {
    expect(cleanStages('x')).toEqual([])
  })
})
