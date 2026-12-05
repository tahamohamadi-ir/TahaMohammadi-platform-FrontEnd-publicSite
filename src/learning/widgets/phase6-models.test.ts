import { describe, expect, it } from 'vitest'
import {
  expansionHtml,
  normalizeCofactor,
  terms,
  toFrac,
} from './cofactor-model'
import { inside } from './hotspot-model'
import { explain, normalizeMatmul } from './matmul-model'
import { classify, clipLine, clipPlane, type V3 } from './planes3d-model'
import { normalizePlot, renderPlotSvg } from './plot-model'

describe('phase 6 models', () => {
  it('explains one product entry', () => {
    const cfg = normalizeMatmul({
      id: 'm',
      a: [
        [1, -2],
        [3, 4],
      ],
      b: [[5], ['1/2']],
    })
    expect(explain(cfg, 0, 0)).toBe('c₁₁ = 1·5 + (-2)·1/2 = 4')
  })
  it('gives the same determinant along every line', () => {
    const cfg = normalizeCofactor({
      id: 'c',
      matrix: [
        [2, 0, 1, 3],
        [1, 1, 0, 2],
        [0, 4, 1, 1],
        [3, 0, 2, 1],
      ],
    })
    const m = toFrac(cfg.matrix)
    const dets = (['r', 'c'] as const).flatMap((kind) =>
      [0, 1, 2, 3].map((k) =>
        terms(m, { kind, k }).reduce((s, x) => s + Number(x.value), 0),
      ),
    )
    expect(new Set(dets).size).toBe(1)
    expect(cfg.along).toEqual({ kind: 'c', k: 1 })
    expect(
      expansionHtml(
        cfg,
        { kind: 'r', k: 0 },
        {
          cofRow: 'row {n}',
          cofCol: 'col {n}',
          cofAlongLine: 'along {line}',
          cofSkip: 'skip',
        },
      ),
    ).toContain('along row 1')
  })
  it('classifies three planes', () => {
    const P = (a: number, b: number, c: number, d: number): [V3, number] => [
      [a, b, c],
      d,
    ]
    expect(classify([P(1, 0, 0, 1), P(0, 1, 0, 2), P(0, 0, 1, 3)])).toEqual({
      kind: 'one',
      p: [1, 2, 3],
    })
    expect(classify([P(1, 1, 1, 1), P(1, -1, 0, 0), P(2, 0, 1, 1)]).kind).toBe(
      'line',
    )
    expect(classify([P(1, 1, 1, 1), P(2, 2, 2, 2), P(3, 3, 3, 3)]).kind).toBe(
      'plane',
    )
    expect(classify([P(1, 1, 1, 1), P(1, 1, 1, 2), P(0, 0, 1, 0)]).kind).toBe(
      'none',
    )
    expect(clipPlane([0, 0, 1], 0, 2)).toHaveLength(4)
    expect(clipPlane([0, 0, 1], 5, 2)).toEqual([])
    expect(clipLine([0, 0, 0], [1, 0, 0], 2)).toEqual([
      [-2, 0, 0],
      [2, 0, 0],
    ])
  })
  it('tests points in polygons', () => {
    const sq: [number, number][] = [
      [10, 10],
      [20, 10],
      [20, 20],
      [10, 20],
    ]
    expect(inside(15, 15, sq)).toBe(true)
    expect(inside(25, 15, sq)).toBe(false)
  })
  it('picks a y range and breaks curves at poles', () => {
    const { cfg, errors } = normalizePlot(
      { id: 'p', fns: ['1/x'], x: [-2, 2], y: [-5, 5] },
      new Map(),
    )
    expect(errors).toEqual([])
    const d = renderPlotSvg(cfg, {}).match(/lx-plot__fn[^>]*d="([^"]*)"/)![1]
    expect(d.match(/M/g)!.length).toBeGreaterThanOrEqual(2)
    const auto = normalizePlot(
      { id: 'q', fns: ['x^2'], x: [-2, 2] },
      new Map(),
    ).cfg
    expect(auto.y[0]).toBeLessThanOrEqual(0)
    expect(auto.y[1]).toBeGreaterThanOrEqual(4)
  })
})
