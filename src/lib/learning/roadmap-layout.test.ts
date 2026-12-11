import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { ROADMAP } from '../__fixtures__/roadmap-detail'
import { layoutRoadmap, NODE_H, wrapLabel } from './roadmap-layout'
import { roadmapSvg } from './roadmap-svg'

const overlaps = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('layoutRoadmap', () => {
  it('places core steps on the spine and optional steps beside it', () => {
    const layout = layoutRoadmap(ROADMAP.stages, false)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.id, n]))
    expect(byId.calc.side).toBe('spine')
    expect(byId.proofs.side).toBe('start')
    expect(byId.proofs.x).toBeLessThan(byId.calc.x)
    expect(byId.calc.y).toBe(byId.proofs.y)
    expect(byId.vectors.y).toBeGreaterThan(byId.calc.y)
    expect(layout.stages.map((s) => s.id)).toEqual(['base', 'linear', 'tools'])
  })

  it('puts a choice group side by side inside one box', () => {
    const layout = layoutRoadmap(ROADMAP.stages, false)
    const torch = layout.nodes.find((n) => n.id === 'torch')!
    const jax = layout.nodes.find((n) => n.id === 'jax')!
    expect(torch.y).toBe(jax.y)
    expect(layout.choices).toHaveLength(1)
    const box = layout.choices[0]
    expect(box.y).toBeLessThanOrEqual(torch.y)
    expect(box.y + box.h).toBeGreaterThanOrEqual(torch.y + NODE_H)
  })

  it('mirrors x for right-to-left', () => {
    const ltr = layoutRoadmap(ROADMAP.stages, false)
    const rtl = layoutRoadmap(ROADMAP.stages, true)
    for (const n of ltr.nodes) {
      const m = rtl.nodes.find((o) => o.id === n.id)!
      expect(m.x + m.w / 2).toBeCloseTo(ltr.width - (n.x + n.w / 2))
      expect(m.y).toBe(n.y)
    }
  })

  it('never lets two steps overlap, even with many optional steps', () => {
    const nodes = Array.from({ length: 14 }, (_, i) => ({
      id: `n${i}`,
      label: `Step ${i}`,
      importance: i % 3 ? 'optional' : 'core',
    }))
    const layout = layoutRoadmap([{ id: 's', title: 'S', nodes }], true)
    expect(layout.nodes).toHaveLength(14)
    for (const a of layout.nodes)
      for (const b of layout.nodes)
        if (a !== b) expect(overlaps(a, b)).toBe(false)
  })

  it('wraps long labels into two lines', () => {
    expect(wrapLabel('Matrices and linear maps')).toEqual([
      'Matrices and linear',
      'maps',
    ])
    expect(wrapLabel('Vectors')).toEqual(['Vectors'])
  })
})

describe('roadmapSvg', () => {
  it('links every step to its entry and marks content state', () => {
    const svg = roadmapSvg(ROADMAP.stages, {
      rtl: false,
      label: 'Map',
      pickOne: 'Pick one',
    })
    for (const stage of ROADMAP.stages)
      for (const node of stage.nodes)
        expect(svg).toContain(`href="#n-${node.id}"`)
    expect(svg).toContain('data-content="partial"')
    expect(svg).toContain('rm-choice')
    // The spine already shows a step that follows the one just above it…
    expect(svg).not.toContain('data-from="calc" data-to="vectors"')
    // …and every member of a choice group the step before the group.
    expect(svg).not.toContain('data-to="torch"')
    expect(svg).not.toContain('data-to="jax"')
  })

  it('draws a requirement the spine order does not show', () => {
    const svg = roadmapSvg(
      [
        {
          id: 's',
          title: 'S',
          nodes: [
            { id: 'a', label: 'A', importance: 'core' },
            { id: 'b', label: 'B', importance: 'core' },
            { id: 'c', label: 'C', importance: 'core', requires: ['a'] },
            { id: 'o', label: 'O', importance: 'optional', requires: ['b'] },
          ],
        },
      ],
      { rtl: false, label: 'x', pickOne: 'y', number: (n) => `#${n}` },
    )
    expect(svg).toContain('data-from="a" data-to="c"')
    expect(svg).toContain('data-from="b" data-to="o"')
    expect(svg).toContain('#1. S')
  })

  it('escapes text', () => {
    const svg = roadmapSvg(
      [
        {
          id: 's',
          title: '<b>',
          nodes: [{ id: 'a', label: 'A & "B"', importance: 'core' }],
        },
      ],
      { rtl: true, label: 'x', pickOne: 'y' },
    )
    expect(svg).not.toContain('<b>')
    expect(svg).toContain('A &amp; &quot;B&quot;')
  })

  it('stays within the size budget for a 120-step roadmap', () => {
    const stages = Array.from({ length: 12 }, (_, s) => ({
      id: `s${s}`,
      title: `Stage number ${s}`,
      nodes: Array.from({ length: 10 }, (_, n) => ({
        id: `s${s}n${n}`,
        label: `A fairly long step label ${n}`,
        importance: n % 2 ? 'optional' : 'core',
        requires: n > 1 ? [`s${s}n${n - 2}`] : [],
        contentState: 'on-site',
      })),
    }))
    const svg = roadmapSvg(stages, { rtl: true, label: 'x', pickOne: 'y' })
    expect(gzipSync(svg).length).toBeLessThan(18 * 1024)
  })
})
