import { describe, expect, it } from 'vitest'

import {
  ARM,
  cleanViews,
  eegPath,
  paintSql,
  panelMarkup,
  seriesFor,
  solveArm,
  type PanelLabels,
  type QuestionView,
} from './q2v'

const labels: PanelLabels = {
  checked: 'validated',
  note: 'illustrative',
  reachable: 'reachable',
  blocked: 'blocked',
  outOfReach: 'out of reach',
  live: 'live',
  noData: 'no data',
  flagged: 'flagged',
}

describe('seriesFor', () => {
  it('is deterministic', () => {
    expect(seriesFor('band')).toEqual(seriesFor('band'))
  })

  it('has seven bars and 28 points for the line views', () => {
    expect(seriesFor('bars').points).toHaveLength(7)
    expect(seriesFor('band').points).toHaveLength(28)
    expect(seriesFor('gaps').points).toHaveLength(28)
  })

  it('leaves real gaps in the gaps view and flags the band outliers', () => {
    expect(seriesFor('gaps').points.some((p) => p.v === null)).toBe(true)
    expect(seriesFor('band').points.filter((p) => p.flag)).toHaveLength(2)
  })
})

describe('eegPath', () => {
  it('draws a path that moves with time', () => {
    expect(eegPath(0, 0).startsWith('M')).toBe(true)
    expect(eegPath(0, 0)).not.toBe(eegPath(0, 1))
  })
})

describe('solveArm', () => {
  it('reports a point beyond both links as out of reach', () => {
    expect(solveArm(ARM.bx + ARM.l1 + ARM.l2 + 60, ARM.by).far).toBe(true)
  })

  it('reaches a free point without touching the obstacle', () => {
    const k = solveArm(ARM.bx + 60, ARM.by - 100)
    expect(k.far).toBe(false)
    expect(k.blocked).toBe(false)
  })

  it('reports a target inside the obstacle as blocked or avoided', () => {
    const k = solveArm(ARM.ox, ARM.oy)
    expect(typeof k.blocked).toBe('boolean')
    expect(Number.isFinite(k.ex) && Number.isFinite(k.ey)).toBe(true)
  })
})

describe('paintSql', () => {
  it('wraps keywords and escapes markup', () => {
    expect(paintSql('SELECT a FROM b')).toBe('<b>SELECT</b> a <b>FROM</b> b')
    expect(paintSql('x < 1')).toBe('x &lt; 1')
  })
})

describe('panelMarkup', () => {
  const views: QuestionView[] = [
    { tab: 'One', question: 'How many <b>?', sql: 'SELECT 1', kind: 'bars' },
    { tab: 'Two', question: 'Where?', sql: 'SELECT 2', kind: 'gaps' },
  ]

  it('prints the first view with all editable labels and escaped text', () => {
    const html = panelMarkup(views, labels, 0)
    expect(html).toContain('aria-selected="true">One')
    expect(html).toContain('validated')
    expect(html).toContain('illustrative')
    expect(html).toContain('How many &lt;b&gt;?')
    expect(html).not.toContain('<b>?')
  })

  it('returns nothing for an empty list', () => {
    expect(panelMarkup([], labels, 0)).toBe('')
  })
})

describe('cleanViews', () => {
  it('keeps well-formed views and detects Arabic script', () => {
    const views = cleanViews([
      { tab: 'a', question: 'میانگین؟', sql: 'SELECT 1', kind: 'bars' },
      { tab: 'b', question: 'q', sql: 's', kind: 'pie' },
      { tab: 'c', question: 'q' },
      null,
    ])
    expect(views).toHaveLength(1)
    expect(views[0].rtl).toBe(true)
  })

  it('accepts only arrays', () => {
    expect(cleanViews('nope')).toEqual([])
  })
})
