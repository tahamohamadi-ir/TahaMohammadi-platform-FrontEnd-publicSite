import { it, expect } from 'vitest'
import { compileLmd } from './lmd'
const stage = (lab: string, locale: 'fa' | 'en' = 'fa') =>
  compileLmd(
    [
      '## Example',
      '',
      ':::stage',
      '```chart',
      'id: arbitrary',
      'kind: bar',
      lab,
      "x: ['a','b']",
      'series: [{name: w, values: [0.75, 0.25]}]',
      '```',
      ':::',
    ].join('\n'),
    { locale },
  )
it.each(['dot', 'softmax', 'attention'])('opts into %s by markup', (kind) => {
  for (const locale of ['fa', 'en'] as const) {
    const result = stage('lab: ' + kind, locale)
    expect(result.issues).toEqual([])
    expect(result.steps[0].stageHtml).toContain(
      `<lx-math-lab lang="${locale}" data-kind="${kind}">`,
    )
    expect(result.steps[0].stageHtml).toContain('<figure')
  }
})
it('keeps ordinary and malformed labs static', () => {
  expect(stage('').steps[0].stageHtml).not.toContain('lx-math-lab')
  const bad = stage('lab: unknown')
  expect(bad.issues[0]?.code).toBe('invalid-math-lab')
  expect(bad.steps[0].stageHtml).not.toContain('lx-math-lab')
})
const custom = {
  dot: { kind: 'dot', range: [-5, 5, 0.5, 1], u: [2, 3], vx: 4 },
  softmax: { kind: 'softmax', range: [-5, 5, 0.5, -1], base: 3, shift: 800 },
  attention: {
    kind: 'attention',
    range: [-2, 2, 0.1, 1],
    keys: [-1, 1],
    values: [2, 6],
  },
}
it.each(Object.values(custom))(
  'preserves configurable $kind parameters',
  (config) => {
    for (const locale of ['fa', 'en'] as const) {
      const result = stage('lab: ' + JSON.stringify(config), locale)
      expect(result.issues).toEqual([])
      expect(result.steps[0].stageHtml).toContain('data-config=')
    }
  },
)
it.each([
  { ...custom.dot, u: [0, 0] },
  { ...custom.softmax, shift: '800' },
  { ...custom.attention, keys: [1] },
  { ...custom.dot, range: [1, 2, 0, 1] },
  { ...custom.attention, values: ['<script>', 2] },
])('rejects invalid parameters %j', (config) => {
  const result = stage('lab: ' + JSON.stringify(config))
  expect(result.issues[0]?.code).toBe('invalid-math-lab')
  expect(result.steps[0].stageHtml).toContain('<figure')
})
