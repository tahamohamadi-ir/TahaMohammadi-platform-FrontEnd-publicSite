import { describe, expect, it } from 'vitest'
import { normalizeChart, renderChartSvg, ticks } from './chart'
import { compileLmd } from './lmd'

describe('chart', () => {
  it('normalises kinds, series and the y range', () => {
    const c = normalizeChart({
      kind: 'pie',
      x: ['a', 'b'],
      series: [
        { name: 's', values: [3, '5'] },
        { name: 'bad', values: ['x'] },
      ],
    })
    expect(c.kind).toBe('bar')
    expect(c.series).toHaveLength(1)
    expect(c.series[0].values).toEqual([3, 5])
    expect(c.y).toMatchObject({ min: 0, max: 5 })
  })

  it('picks round ticks', () => {
    expect(ticks(0, 100)).toEqual([0, 25, 50, 75, 100])
    expect(ticks(0, 1)).toEqual([0, 0.25, 0.5, 0.75, 1])
  })

  it('draws bars, a horizontal bar and a line with escaped labels', () => {
    const base = {
      x: ['<span>', 'b'],
      series: [{ name: 'n', values: [40, 80] }],
      y: { min: 0, max: 100, unit: '%' },
      alt: 'score "by tag"',
    }
    const bar = renderChartSvg(normalizeChart({ ...base, kind: 'bar' }))
    expect(bar.match(/class="lx-ch__bar"/g)).toHaveLength(2)
    expect(bar).toContain('&lt;span&gt;')
    expect(bar).toContain('aria-label="score &quot;by tag&quot;"')
    const h = renderChartSvg(normalizeChart({ ...base, kind: 'hbar' }))
    expect(h).toContain('80%')
    const line = renderChartSvg(normalizeChart({ ...base, kind: 'line' }))
    expect(line).toContain('<polyline')
  })

  it('compiles a chart fence to a figure', () => {
    const out = compileLmd(
      '## A\n\n```chart\nid: c1\nkind: bar\nx: [a, b]\nseries:\n  - {name: s, values: [1, 2]}\ncaption: Two bars\n```\n',
      { locale: 'en' },
    )
    expect(out.issues).toEqual([])
    expect(out.steps[0].html).toContain('<figure class="lx-chart" id="lx-c1">')
    expect(out.steps[0].html).toContain('Two bars')
  })
})
