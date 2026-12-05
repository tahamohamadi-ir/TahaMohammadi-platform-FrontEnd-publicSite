import { describe, expect, it } from 'vitest'
import { compileLmd } from './lmd'

const ctx = { locale: 'en' as const, glossaryHref: '/g/' }
const html = (src: string) => {
  const out = compileLmd(src, ctx)
  return {
    issues: out.issues,
    widgets: out.widgets,
    quizzes: out.quizzes,
    html: out.steps.map((s) => s.html + s.stageHtml).join(''),
  }
}
const lines = (...l: string[]) => l.join('\n') + '\n'
const fence = (meta: string, ...body: string[]) => [
  '```' + meta,
  ...body,
  '```',
]

describe('tangle (P3-03)', () => {
  it('renders a draggable number and a computed value', () => {
    const r = html(
      lines(
        '## S',
        '',
        'If k is :num[3]{#k min=1 max=5 step=1}, the area is :out{e="k*k"}.',
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toMatch(
      /<lx-num class="lx-num" data-var="k" data-min="1" data-max="5" data-step="1" data-value="3">3<\/lx-num>/,
    )
    expect(r.html).toMatch(
      /<lx-out class="lx-out" data-e="k\*k" data-digits="2">9<\/lx-out>/,
    )
    expect(r.widgets).toContain('tangle')
  })
  it('reports bad numbers, unknown variables and bad expressions', () => {
    const codes = (s: string) =>
      html(lines('## S', '', s)).issues.map((i) => i.code)
    expect(codes(':num[9]{#k min=1 max=5}')).toEqual(['tangle-config'])
    expect(codes(':num[1]{#pi min=0 max=5}')).toEqual(['tangle-name'])
    expect(codes(':out{e="q+1"}')).toEqual(['tangle-undefined'])
    expect(codes(':num[1]{#k min=0 max=5} :out{e="k+"}')).toEqual([
      'tangle-expr',
    ])
  })
  it('uses Persian digits on Persian pages', () => {
    const out = compileLmd(
      lines('## S', '', ':num[2]{#k min=0 max=9} :out{e="k*10"}'),
      {
        locale: 'fa',
      },
    )
    const h = out.steps[0].html
    expect(h).toContain('>۲</lx-num>')
    expect(h).toContain('>۲۰</lx-out>')
  })
})

describe('plot and formula (P6-04)', () => {
  it('draws functions with params, shared with formula and :out', () => {
    const r = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget plot',
          'id: p1',
          'fns: ["a*x^2 + b", {f: "x", label: "line"}]',
          'params: {a: [-2, 2, 0.5, 1], b: [-3, 3, 1, 0]}',
          'x: [-3, 3]',
          'points: [[1, "a+b", "P"]]',
          'shade: {fn: 0, from: 0, to: 1}',
          'trace: {fn: 0, var: t}',
        ),
      ),
    )
    expect(r.issues.map((i) => i.message)).toEqual([
      'trace.var must be one of the params',
    ])
    const ok = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget plot',
          'id: p1',
          'fns: ["a*x^2 + b"]',
          'params: {a: [-2, 2, 0.5, 1], b: [-3, 3, 1, 0]}',
          'points: [[1, "a+b", "P"]]',
        ),
        '',
        'Value at 1: :out{e="a+b"}',
        '',
        ...fence(
          'widget formula',
          'id: f1',
          String.raw`tex: 'y = \var{a}x^2 + \var{b}'`,
          'symbols: [{tex: a, text: "how steep"}]',
        ),
      ),
    )
    expect(ok.issues).toEqual([])
    expect(ok.html).toContain('<lx-plot class="lx-plot" id="lx-p1"')
    expect(ok.html).toContain('class="lx-plot__fn lx-c-1"')
    expect(ok.html).toContain(
      'data-var="a" type="range" min="-2" max="2" step="0.5" value="1"',
    )
    expect(ok.html).toContain(
      '<lx-out class="lx-out" data-e="a+b" data-digits="2">1</lx-out>',
    )
    expect(ok.html).toContain('lx-v lx-v-a')
    expect(ok.html).toContain('how steep')
    expect(ok.widgets).toEqual(
      expect.arrayContaining(['plot', 'formula', 'tangle']),
    )
  })
  it('rejects unknown variables and bad params', () => {
    const r = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget plot',
          'id: p',
          'fns: ["q*x"]',
          'params: {a: [3, 1, 1]}',
        ),
      ),
    )
    expect(r.issues.map((i) => i.message)).toEqual([
      "param 'a' must be [min, max, step, default]",
      "fns[0] uses unknown variable 'q'",
    ])
    const f = html(
      lines(
        '## S',
        '',
        ...fence('widget formula', 'id: f', String.raw`tex: '\var{z}'`),
      ),
    )
    expect(f.issues.map((i) => i.code)).toEqual(['tangle-undefined'])
  })
})

describe('matmul and cofactor (P6-01, P6-02)', () => {
  it('shows A × B = AB with clickable entries and the compose view', () => {
    const r = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget matmul',
          'id: m1',
          'a: [[1, 2], [3, 4]]',
          'b: [[0, 1], [1, 0]]',
          'compose: true',
        ),
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toContain('<lx-matmul class="lx-mm" id="lx-m1"')
    expect(r.html.match(/class="lx-mm__cell"/g)).toHaveLength(4)
    expect(r.html).toContain('data-r="0" data-c="0">2</button>')
    expect(r.html.match(/class="lx-m2__plane"/g)).toHaveLength(3)
    const bad = html(
      lines(
        '## S',
        '',
        ...fence('widget matmul', 'id: m2', 'a: [[1, 2]]', 'b: [[1, 2]]'),
      ),
    )
    expect(bad.issues[0].message).toContain(
      'columns of a (2) must equal rows of b (1)',
    )
  })
  it('expands along the line with the most zeros', () => {
    const r = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget cofactor',
          'id: c1',
          'matrix: [[1, 2, 0], [3, -1, 2], [0, 1, 4]]',
        ),
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html).toContain('data-line="r1" aria-pressed="true"')
    expect(r.html).toContain('det = -6 − 24 = <strong>-30</strong>')
    const bad = html(
      lines(
        '## S',
        '',
        ...fence('widget cofactor', 'id: c2', 'matrix: [[1, 2, 3]]'),
      ),
    )
    expect(bad.issues[0].code).toBe('widget-config')
  })
})

describe('planes3d, hotspot and conceptmap (P6-03, P6-05)', () => {
  it('draws planes and states the solution', () => {
    const r = html(
      lines(
        '## S',
        '',
        ':num[3]{#d min=-4 max=4}',
        '',
        ...fence(
          'widget planes3d',
          'id: s1',
          'planes: [[1, 0, 0, 1], [0, 1, 0, 2], [0, 0, 1, d]]',
        ),
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.html.match(/class="lx-p3__face/g)).toHaveLength(3)
    expect(r.html).toContain('The three planes meet at one point: (1, 2, 3)')
  })
  it('makes a hotspot quiz over a diagram', () => {
    const r = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget hotspot',
          'id: h1',
          'prompt: Tap the vector u',
          'diagram: {view: [0, 4, 0, 4], items: [{vector: [3, 1], label: u}]}',
          'regions: [{id: tip, rect: [60, 50, 30, 30], label: "tip of u"}]',
          'answer: tip',
        ),
      ),
    )
    expect(r.issues).toEqual([])
    expect(r.quizzes).toEqual([
      { id: 'h1', type: 'hotspot', points: 1, tags: [] },
    ])
    expect(r.html).toContain(
      '<polygon data-region="tip" points="60,50 90,50 90,80 60,80">',
    )
    const bad = html(
      lines(
        '## S',
        '',
        ...fence(
          'widget hotspot',
          'id: h2',
          'diagram: {items: [{grid: 1}]}',
          'regions: [{id: a, rect: [0,0,10,10]}]',
          'answer: b',
        ),
      ),
    )
    expect(bad.issues[0].code).toBe('widget-config')
  })
  it('lays concept maps out in layers with an accessible list', () => {
    const r = html(
      lines(
        '## S',
        '',
        ...fence(
          'conceptmap',
          'nodes: [{id: a, label: Span}, {id: b, label: Basis}, {id: c, label: Dimension}, {id: d, label: Independence}]',
          'edges: [[a, b], [d, b], [b, c, "counts"]]',
        ),
      ),
    )
    expect(r.issues).toEqual([])
    const layers = r.html.match(/<div class="lx-cm__layer">.*?<\/div>/g) ?? []
    expect(layers).toHaveLength(3)
    expect(layers[0]).toContain('data-id="a"')
    expect(layers[0]).toContain('data-id="d"')
    expect(layers[2]).toContain('data-id="c"')
    expect(r.html).toContain('<span class="lx-cm__rel">counts</span>')
  })
})
