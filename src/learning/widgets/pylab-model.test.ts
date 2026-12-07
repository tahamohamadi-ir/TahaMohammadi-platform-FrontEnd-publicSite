import { describe, expect, it } from 'vitest'

import { compileLmd } from '../../lib/learning/lmd'
import { labOrigin, parseLabMessage } from './pylab-model'

describe('pylab messages', () => {
  it('accepts the runner protocol', () => {
    expect(parseLabMessage({ v: 1, type: 'ready' })).toEqual({ type: 'ready' })
    expect(
      parseLabMessage({
        v: 1,
        type: 'out',
        id: 'a',
        stream: 'stdout',
        text: 'x',
      }),
    ).toMatchObject({ type: 'out', text: 'x' })
  })

  it('rejects anything else', () => {
    for (const bad of [
      null,
      'ready',
      { type: 'ready' },
      { v: 2, type: 'ready' },
      { v: 1, type: 'done' },
      { v: 1, type: 'out', id: 'a', stream: 'html', text: 'x' },
      { v: 1, type: 'out', id: 'a', stream: 'stdout', text: 1 },
      { v: 1, type: 'stopped', id: 'a', reason: 'other' },
    ])
      expect(parseLabMessage(bad)).toBeNull()
  })

  it('is switched off without a valid origin', () => {
    expect(labOrigin(undefined)).toBe('')
    expect(labOrigin('javascript:alert(1)')).toBe('')
    expect(labOrigin('https://lab.example.org/x')).toBe(
      'https://lab.example.org',
    )
  })
})

describe('pylab fence', () => {
  const compile = (body: string) =>
    compileLmd(`## Lab\n\n\`\`\`pylab\n${body}\n\`\`\`\n`, { locale: 'en' })
  const html = (out: ReturnType<typeof compile>) => JSON.stringify(out)

  it('shows the code and the reference output without JavaScript', () => {
    const out = compile(
      'id: lab-1\ntitle: Sum\ntimeout: 5\ncode: |\n  if 1 < 2:\n      print("<b>")\noutput: |\n  <b>',
    )
    expect(out.issues).toEqual([])
    expect(out.widgets).toContain('pylab')
    expect(html(out)).toContain('<lx-pylab')
    expect(html(out)).toContain('data-timeout=\\"5\\"')
    expect(html(out)).toContain('&lt;b&gt;')
    expect(html(out)).not.toContain('<b>')
  })

  it('reports a missing field', () => {
    expect(compile('id: lab-1\ntitle: x\ncode: print(1)').issues[0].code).toBe(
      'pylab-missing-field',
    )
  })
})
