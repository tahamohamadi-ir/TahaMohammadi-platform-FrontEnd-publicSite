import { describe, expect, it } from 'vitest'
import { compileLmd, preprocessTex } from './lmd'

const ctx = { locale: 'en' as const, glossaryHref: '/g/' }
const html = (src: string) => {
  const out = compileLmd(src, ctx)
  return {
    issues: out.issues,
    widgets: out.widgets,
    html: out.steps.map((s) => s.html + s.stageHtml).join(''),
  }
}
const lines = (...l: string[]) => l.join('\n') + '\n'

describe('Learning v2 phase 3 compiler', () => {
  it('colours symbols and highlights parts of formulas', () => {
    expect(preprocessTex(String.raw`\cl{u}{\mathbf u}+\hl{x}`)).toBe(
      String.raw`\htmlClass{lx-c-1 lx-sym-u}{\mathbf u}+\htmlClass{lx-hl}{x}`,
    )
    const r = html(
      lines('## S', '', String.raw`$\cl{v}{\mathbf v}$ and $\cl{3}{w}$`),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toContain('lx-c-2 lx-sym-v')
    expect(r.html).toContain('lx-c-3')
  })

  it('renders a diagram as static SVG with no script', () => {
    const r = html(
      lines(
        '## S',
        '',
        '```diagram',
        'id: d1',
        'view: [-1, 5, -1, 4]',
        'items:',
        '  - {grid: 1}',
        '  - {vector: [3, 1], sym: u, label: "u"}',
        '  - {line: [1, 1, 3], color: 2}',
        '  - {polygon: [[0,0],[3,1],[4,3],[1,2]], fill: 3}',
        'alt: "Parallelogram"',
        'caption: "Sum of $u$ and $v$"',
        '```',
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toContain('<svg class="lx-dg"')
    expect(r.html).toContain('aria-label="Parallelogram"')
    expect(r.html).toContain('lx-c-1 lx-sym-u')
    expect(r.html).not.toContain('<script')
  })

  it('renders every derivation line at build time', () => {
    const r = html(
      lines(
        '## S',
        '',
        '```derive',
        'id: d2',
        'steps:',
        '  - tex: "a = b"',
        '    note: "start"',
        String.raw`  - tex: "= \\hl{c}"`,
        '    note: "swap"',
        '```',
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.widgets).toContain('derive')
    expect(r.html.match(/class="lx-derive__step"/g)).toHaveLength(2)
    expect(r.html).toContain('lx-hl')
  })

  it('wraps a predict box around a promptless quiz and a reveal', () => {
    const r = html(
      lines(
        '## S',
        '',
        ':::predict[What happens to det A?]',
        '```quiz',
        'id: p1',
        'type: mcq',
        'choices: ["same", "negated"]',
        'answer: 1',
        '```',
        '',
        ':::reveal',
        'It changes sign.',
        ':::',
        ':::',
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toContain('<lx-predict')
    expect(r.html).toContain('data-reveal')
    expect(r.html).toContain('"predict":true')
  })

  it('renders order, match, sort, spot and fill quizzes', () => {
    const quiz = (...body: string[]) =>
      html(lines('## S', '', '```quiz', ...body, '```'))
    const order = quiz(
      'id: o1',
      'type: order',
      'prompt: "Order"',
      'items: ["b", "a"]',
      'answer: [1, 0]',
    )
    expect(order.issues).toEqual([])
    expect(order.html).toContain('class="lx-order"')
    const match = quiz(
      'id: m1',
      'type: match',
      'prompt: "Match"',
      'left: ["x", "y"]',
      'right: ["1", "2"]',
      'answer: [[0, 1], [1, 0]]',
    )
    expect(match.issues).toEqual([])
    expect(match.html).toContain('"answer":[1,0]')
    const sort = quiz(
      'id: s1',
      'type: sort',
      'prompt: "Sort"',
      'bins: ["even", "odd"]',
      'items: ["2", "3"]',
      'answer: [0, 1]',
    )
    expect(sort.html).toContain('lx-pair')
    const spot = quiz(
      'id: sp',
      'type: spot',
      'prompt: "Spot"',
      'lines: ["$a$", "$b$"]',
      'answer: 1',
      'feedback: {"0": "Line 1 is fine."}',
    )
    expect(spot.html).toContain('lx-spot')
    expect(spot.html).toContain('Line 1 is fine.')
    const fill = quiz(
      'id: f1',
      'type: fill',
      'prompt: "Fill"',
      String.raw`tex: "\\begin{bmatrix}1&\\square\\\\0&1\\end{bmatrix}"`,
      'answer: [-2]',
    )
    expect(fill.issues).toEqual([])
    expect(fill.html).toContain('lx-fill__tex')
  })

  it('renders rowops with a no-JS script and matrix2d with an SVG', () => {
    const r = html(
      lines(
        '## S',
        '',
        ':::stage',
        '```widget rowops',
        'id: r1',
        'matrix: [[2, 4], [1, 3]]',
        'goal: det',
        'script: ["swap 1 2", "add 2 1 -2"]',
        'caption: "Two moves"',
        '```',
        ':::',
        '',
        '```widget matrix2d',
        'id: m2',
        'matrix: [[1, 1], [0, 1]]',
        'alt: "Shear"',
        '```',
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toContain('R1 ↔ R2')
    expect(r.html).toContain('Determinant: 2')
    expect(r.html).toContain('class="lx-m2__svg"')
  })

  it('reports a bad row operation', () => {
    const r = html(
      lines(
        '## S',
        '',
        '```widget rowops',
        'id: r',
        'matrix: [[1]]',
        'script: ["swap 1 1"]',
        '```',
      ),
    )
    expect(r.issues.map((i) => i.code)).toEqual(['widget-config'])
  })
})
