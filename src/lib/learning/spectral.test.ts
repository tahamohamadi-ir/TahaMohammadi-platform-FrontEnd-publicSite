import { it, expect } from 'vitest'
import { compileLmd } from './lmd'
import {
  spectralConfig,
  project,
  truncate,
  solve,
} from '../../learning/spectral'
const examples = {
  pca: {
    kind: 'pca',
    points: [
      [3, 0],
      [-3, 0],
      [0, 1],
      [0, -1],
    ],
    range: [-90, 90, 1, 0],
  },
  svd: {
    kind: 'svd',
    matrix: [
      [0, 3],
      [2, 0],
      [0, 0],
    ],
    range: [0, 2, 1, 2],
  },
  tsvd: {
    kind: 'tsvd',
    sigma: [1, 0.01],
    truth: [1, 1],
    noise: 0.02,
    range: [0, 1, 0.005, 0],
    cutoff: 0.05,
  },
}
function compile(config: unknown, locale: 'fa' | 'en' = 'fa') {
  return compileLmd(
    [
      '## Example',
      '',
      ':::stage',
      '```chart',
      'kind: bar',
      'lab: ' + JSON.stringify(config),
      "x: ['a','b']",
      'series: [{name: w, values: [1,2]}]',
      '```',
      ':::',
    ].join('\n'),
    { locale },
  )
}
it.each(Object.values(examples))('loads $kind from LMD', (config) => {
  for (const l of ['fa', 'en'] as const) {
    const r = compile(config, l)
    expect(r.issues).toEqual([])
    expect(r.steps[0].stageHtml).toContain('data-config=')
  }
})
it.each([
  {
    ...examples.pca,
    points: [
      [2, 1],
      [2, 1],
    ],
  },
  { ...examples.pca, range: [0, 1, 0, 1] },
  { ...examples.svd, matrix: [[1, 2], [3]] },
  { ...examples.svd, range: [0, 2, 0.5, 1] },
  { ...examples.tsvd, sigma: [1, 0] },
  { ...examples.tsvd, noise: '<script>' },
])('keeps the original for invalid settings %j', (config) => {
  const r = compile(config)
  expect(r.issues[0]?.code).toBe('invalid-math-lab')
  expect(r.steps[0].stageHtml).toContain('<figure')
})
it('centers a translated diagonal cloud and detects its direction', () => {
  const r = project(
    [
      [10, 10],
      [11, 11],
      [12, 12],
    ],
    45,
  )
  expect(r.fraction).toBeCloseTo(1)
  expect(r.angle).toBeCloseTo(45)
  expect(
    project(
      [
        [3, 0],
        [-3, 0],
        [0, 1],
        [0, -1],
      ],
      90,
    ).fraction,
  ).toBeCloseTo(0.1)
})
it('reconstructs the lesson matrix and a non-axis-aligned rank-one matrix', () => {
  const r = truncate(
    [
      [0, 3],
      [2, 0],
      [0, 0],
    ],
    1,
  )
  expect(r.error).toBeCloseTo(2)
  expect(r.sigma[0]).toBeCloseTo(3)
  expect(
    truncate(
      [
        [1, 2],
        [2, 4],
      ],
      1,
    ).error,
  ).toBeCloseTo(0)
  expect(
    truncate(
      [
        [2, 1],
        [1, 2],
      ],
      1,
    ).matrix[0][0],
  ).toBeCloseTo(1.5)
})
it('drops equality and distinguishes residual from reconstruction error', () => {
  const c = spectralConfig(examples.tsvd)
  if (c?.kind !== 'tsvd') throw Error()
  expect(solve(c, 0).error).toBeCloseTo(2)
  expect(solve(c, 0.01).residual).toBeCloseTo(0.03)
  expect(solve(c, 1).error).toBeCloseTo(Math.SQRT2)
})
