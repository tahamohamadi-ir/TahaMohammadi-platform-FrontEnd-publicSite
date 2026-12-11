import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compileInlineLmd, compileLmd } from './lmd'

const pilot = readFileSync(
  new URL('./__fixtures__/linear-combinations.fa.lmd', import.meta.url),
  'utf8',
)

describe('compileLmd', () => {
  const out = compileLmd(pilot, {
    locale: 'fa',
    glossaryHref: '/fa/education/x/glossary/',
  })

  it('compiles the pilot lesson without issues', () => {
    expect(out.issues).toEqual([])
    expect(out.steps.map((s) => s.title)).toEqual([
      'دو حرکت، چند مقصد؟',
      'تعریف',
      'مثال: رسیدن به w',
      'بررسی: نوبت تو',
      'وقتی نمی‌شود',
    ])
  })

  it('renders math at build time and keeps boxes, quizzes, cards and stages', () => {
    const all = out.steps.map((s) => s.html + s.stageHtml).join('')
    expect(all).toContain('class="katex"')
    expect(all).not.toContain(String.raw`$\mathbf`)
    expect(out.steps[1].html).toContain('lx-box--definition')
    expect(out.steps[1].html).toContain('<lx-depth')
    expect(out.steps[0].html).toContain('data-core="0"')
    expect(out.steps[1].core).toBe(true)
    expect(out.steps.every((s) => s.stageHtml.includes('<lx-vectors'))).toBe(
      true,
    )
    expect(out.quizzes.map((q) => q.id)).toEqual(['ch4-l03-q1', 'ch4-l03-q2'])
    expect(out.cards).toHaveLength(3)
    expect(out.steps[2].html).toContain('data-steps="1"')
    expect(out.widgets.sort()).toEqual(['cards', 'quiz', 'vectors'])
  })

  it('shows a scene caption with inline math', () => {
    const r = compileLmd(
      [
        '## S',
        '',
        ':::stage',
        '```widget vectors',
        'id: s1',
        'u: [1, 0]',
        'v: [0, 1]',
        String.raw`caption: "The plane $\\mathbb{R}^2$"`,
        '```',
        ':::',
        '',
      ].join('\n'),
      { locale: 'en', glossaryHref: '/g/' },
    )
    expect(r.issues).toEqual([])
    const html = r.steps.map((s) => s.html + s.stageHtml).join('')
    expect(html).toContain('class="lx-widget-caption"')
    expect(html).toContain('class="katex"')
  })

  it('drops raw HTML and reports unknown directives', () => {
    const r = compileLmd(
      '## A\n\n<script>alert(1)</script>\n\n:::nope\nx\n:::\n\n::chart\n',
      { locale: 'en' },
    )
    expect(r.steps[0].html).not.toContain('<script>alert')
    expect(r.issues.map((i) => i.code)).toEqual([
      'unknown-directive',
      'unknown-directive',
    ])
  })

  it('keeps colons in prose as text (D:10, F:R^n, 41:2311)', () => {
    const r = compileLmd(
      [
        '## A',
        '',
        '| Step | Merge |',
        '| --- | --- |',
        '| 1 | D:10 and C:20 |',
        '',
        'For F:R^n→R^m, see IMA JNA 41:2311–2330.',
        '',
      ].join('\n'),
      { locale: 'en' },
    )
    const html = r.steps[0].html
    expect(html).toContain('D<span>:10</span> and C<span>:20</span>')
    expect(html).toContain('F<span>:R</span>^n→R^m')
    expect(html).toContain('41<span>:2311</span>–2330')
    // Plain prose is not an authoring mistake; only a directive-shaped use is.
    expect(r.issues).toEqual([])
  })

  it('shows an unknown inline directive as written and reports it', () => {
    const r = compileLmd('## A\n\nsee :trem[entropy]{id=h} here\n', {
      locale: 'en',
    })
    expect(r.steps[0].html).toContain(
      'see <span>:trem[entropy]{id="h"}</span> here',
    )
    expect(r.issues.map((i) => i.code)).toEqual(['unknown-directive'])
  })

  it('reports broken YAML and missing media', () => {
    const r = compileLmd('```quiz\nid: [\n```\n\n::figure{media=4}\n', {
      locale: 'en',
    })
    expect(r.issues.map((i) => i.code)).toEqual(['yaml-error', 'media-missing'])
  })

  it('renders figures from the media map and inline english', () => {
    const html = compileInlineLmd(
      '::figure{media=4 caption="a $x$"}\n\nsee :en[Span]',
      {
        locale: 'fa',
        media: { '4': { url: '/m/4.png', altFa: 'شکل' } },
      },
    )
    expect(html).toContain('<img src="/m/4.png" alt="شکل"')
    expect(html).toContain('<bdi lang="en" dir="ltr">Span</bdi>')
    expect(html).toContain('class="katex"')
  })
})

it('uses a static version of the authored plot as the lesson preview', () => {
  const source = [
    '## Intuition',
    '',
    ':::stage',
    '```widget plot',
    'id: slope-demo',
    'fns: ["x^2", "2*x-1"]',
    'x: [-1, 3]',
    'y: [-3, 5]',
    'alt: Parabola and its tangent',
    '```',
    ':::',
  ].join('\n')
  const lesson = compileLmd(source, { locale: 'en' })
  expect(lesson.issues).toEqual([])
  expect(lesson.plotPreviewSvg).toContain('Parabola and its tangent')
  expect(lesson.plotPreviewSvg).not.toContain('id="lx-slope-demo"')
  expect(lesson.steps[0].stageHtml).toContain(lesson.plotPreviewSvg)
  expect(
    compileLmd('## Text only', { locale: 'en' }).plotPreviewSvg,
  ).toBeUndefined()
})
