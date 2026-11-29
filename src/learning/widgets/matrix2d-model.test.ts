import { describe, expect, it } from 'vitest'
import {
  det2,
  lerpM,
  normalizeMatrix2d,
  reachesGoal,
  renderMatrix2dSvg,
} from './matrix2d-model'

describe('matrix2d model', () => {
  const cfg = normalizeMatrix2d({
    id: 'm',
    matrix: [
      [2, 1],
      [0, 1],
    ],
    goal: {
      matrix: [
        [0, -1],
        [1, 0],
      ],
    },
  })

  it('interpolates from the identity and computes det', () => {
    expect(lerpM(cfg.matrix, 0)).toEqual([
      [1, 0],
      [0, 1],
    ])
    expect(det2(lerpM(cfg.matrix, 1))).toBe(2)
  })

  it('detects the goal within tolerance', () => {
    expect(
      reachesGoal(cfg, [
        [0.005, -1],
        [1, 0],
      ]),
    ).toBe(true)
    expect(reachesGoal(cfg, cfg.matrix)).toBe(false)
  })

  it('marks a flipped unit square', () => {
    const svg = renderMatrix2dSvg(
      cfg,
      [
        [0, 1],
        [1, 0],
      ],
      'swap',
    )
    expect(svg).toContain('is-flipped')
    expect(svg).toContain('aria-label="swap"')
  })
})
