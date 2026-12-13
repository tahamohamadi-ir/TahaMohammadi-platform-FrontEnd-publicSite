import { it, expect } from 'vitest'
import { compileLmd } from './lmd'
import { evaluateLab, parseLab } from '../../learning/gradient-lab'
const cases = {
  descent: {
    range: [0, 0.5, 0.025, 0.1],
    initial: 4,
    center: 2,
    curvature: 6,
    steps: 5,
  },
  jacobian: { range: [-0.5, 0.5, 0.05, 0.2], radius: 2 },
  backprop: { range: [-2, 3, 0.25, 1], x2: 2, matrix: [2, 1, 0, 1] },
  chain: { range: [0, 0.6, 0.05, 0.1], x: 2, y: 0, w: 0, b: 0, v: 2 },
}
function compile(config: unknown) {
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
    { locale: 'en' },
  )
}
it.each(Object.entries(cases))(
  'compiles %s from author settings',
  (kind, params) => {
    const r = compile({ kind, ...params })
    expect(r.issues).toEqual([])
    expect(r.steps[0].stageHtml).toContain('data-config=')
  },
)
it.each([
  { steps: 100 },
  { range: [0, 1, 0, 0] },
  { range: [0, 1, 0.2, 0.3] },
  { x: '<script>' },
  { curvature: -1 },
])('rejects invalid settings %j', (bad) => {
  const r = compile({ kind: 'descent', ...cases.descent, ...bad })
  expect(r.issues[0]?.code).toBe('invalid-math-lab')
  expect(r.steps[0].stageHtml).toContain('<figure')
})
it('uses author parameters for every calculation', () => {
  const calc = (kind: keyof typeof cases, x: number) =>
    evaluateLab(parseLab({ kind, ...cases[kind] })!, x)
  expect(calc('descent', 0.1).values[1]).toBeCloseTo(2.8)
  expect(calc('descent', 0.4).values[1]).toBeCloseTo(-0.8)
  expect(calc('jacobian', 0).result).toBe(0)
  expect(calc('backprop', 1).values).toEqual([4, 2, 8, 4, 16, 12])
  expect(calc('chain', 0.1).values.slice(-3)).toEqual([-0.1, -0.05, 1.95])
})
