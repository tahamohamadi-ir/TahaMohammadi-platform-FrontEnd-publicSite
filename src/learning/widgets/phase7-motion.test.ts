import { describe, expect, it } from 'vitest'
import { compileLmd } from '../../lib/learning/lmd'
import {
  arrowStages,
  atlasIds,
  explodeOffset,
  normalizeBrainmap,
  renderBrainmapSvg,
} from './brainmap-model'
import { average, normalizeErp, trials, wave } from './erp-model'

const compile = (body: string, locale: 'fa' | 'en' = 'en') => {
  const out = compileLmd(`## S\n\n${body}\n`, { locale, glossaryHref: '/g/' })
  return { ...out, html: out.steps.map((s) => s.html + s.stageHtml).join('') }
}

describe('brainmap motion (P6-07)', () => {
  it('has eye, ear and pathway atlases', () => {
    expect(atlasIds('eye')).toEqual(
      expect.arrayContaining(['cornea', 'lens', 'retina', 'fovea']),
    )
    expect(atlasIds('ear')).toEqual(
      expect.arrayContaining(['eardrum', 'malleus', 'cochlea', 'canals']),
    )
    expect(atlasIds('pathway')).toEqual(
      expect.arrayContaining(['chiasm', 'lgn', 'radiation', 'v1']),
    )
  })

  it('draws every part of an organ, faintly when not listed', () => {
    const { cfg, errors } = normalizeBrainmap({
      id: 'e',
      view: 'eye',
      regions: [{ id: 'lens', label: 'Lens' }],
    })
    expect(errors).toEqual([])
    const svg = renderBrainmapSvg(cfg)
    expect(svg.match(/data-region=/g)).toHaveLength(1)
    expect(svg.match(/class="lx-bm__base"/g)!.length).toBe(
      atlasIds('eye').length - 1,
    )
  })

  it('pulls parts apart, lobes with their sub-areas', () => {
    expect(explodeOffset('lateral', 'motor')).toEqual(
      explodeOffset('lateral', 'frontal'),
    )
    expect(explodeOffset('eye', 'cornea')[0]).toBeLessThan(0)
    expect(explodeOffset('pathway', 'chiasm')).toEqual([0, 0])
    const { cfg } = normalizeBrainmap({
      id: 'l',
      explode: true,
      regions: [{ id: 'v1', label: 'V1' }],
    })
    const svg = renderBrainmapSvg(cfg)
    expect(svg).toContain('has-explode')
    expect(svg).toMatch(/data-ex="[-\d.]+ [-\d.]+"/)
  })

  it('checks where explode and measure work', () => {
    const e = (raw: Record<string, unknown>) =>
      normalizeBrainmap({ id: 'x', ...raw }).errors.join(' | ')
    expect(e({ view: 'eeg1020', explode: true })).toMatch(/explode works/)
    expect(
      e({
        view: 'lateral',
        measure: true,
        regions: [{ id: 'v1', label: 'V' }],
      }),
    ).toMatch(/measure works/)
    expect(e({ view: 'eeg1020', flow: 'yes' })).toMatch(/flow must be/)
  })

  it('orders arrows into stages along a chain', () => {
    expect(
      arrowStages([
        { from: 'b', to: 'c', label: '' },
        { from: 'a', to: 'b', label: '' },
        { from: 'b', to: 'd', label: '' },
      ]),
    ).toEqual([1, 0, 1])
  })

  it('draws the deep view pulled apart, lobes over opaque inner parts', () => {
    expect(atlasIds('deep')).toEqual(
      expect.arrayContaining(['thalamus', 'hippocampus', 'pons', 'frontal']),
    )
    expect(explodeOffset('deep', 'thalamus')).toEqual([0, 0])
    expect(explodeOffset('deep', 'frontal')[1]).toBeLessThan(0)
    const { cfg, errors } = normalizeBrainmap({
      id: 'd',
      view: 'deep',
      explode: true,
      regions: [{ id: 'thalamus', label: 'T' }],
    })
    expect(errors).toEqual([])
    const svg = renderBrainmapSvg(cfg)
    expect(svg).toContain('is-exploded')
    expect(svg).toMatch(
      /data-ex="-46 -30" style="transform:translate\(-46px,-30px\)"/,
    )
    expect(svg.match(/lx-bm__back/g)).toHaveLength(atlasIds('deep').length)
  })

  it('offers the 3D model only in the deep view', () => {
    const e = (raw: Record<string, unknown>) =>
      normalizeBrainmap({ id: 'x', ...raw }).errors.join(' | ')
    expect(e({ view: 'lateral', model3d: true })).toMatch(/model3d works/)
    expect(e({ view: 'deep', model3d: 'yes' })).toMatch(/model3d must be/)
    const out = compile(
      '```widget brainmap\nid: d3\nview: deep\nmodel3d: true\nregions:\n  - { id: frontal, label: Front }\n```',
    )
    expect(out.issues).toEqual([])
    expect(out.html).toContain('"model3d":true')
    expect(out.html).toContain('"labels":{"frontal":"Front"}')
  })

  it('draws the 10–20 tape and the pathway routes without JS', () => {
    const out = compile(
      '```widget brainmap\nid: m\nview: eeg1020\nmeasure: true\n```\n\n```widget brainmap\nid: p\nview: pathway\nflow: true\nregions:\n  - { id: chiasm, label: Chiasm }\n```',
    )
    expect(out.issues).toEqual([])
    expect(out.html).toContain('lx-bm__tape')
    expect(out.html).toContain('20%')
    expect(out.html.match(/lx-bm__route /g)).toHaveLength(6)
  })
})

describe('signal and lif motion (P6-07)', () => {
  it('renders the stack and the sweep clip', () => {
    const out = compile(
      '```widget signal\nid: s\ncomponents:\n  - { f: 4, a: 1 }\n  - { f: 10, a: 2 }\nstack: true\nsweep: true\n```',
    )
    expect(out.issues).toEqual([])
    expect(out.html).toContain('lx-sg__stacksvg')
    expect(out.html.match(/lx-sg__row /g)).toHaveLength(2)
    expect(out.html).toContain('lx-sg__clip')
    expect(out.html).toContain('lx-sg__cursor')
  })

  it('draws the neuron next to the trace', () => {
    const out = compile('```widget lif\nid: l\ncurrent: 2\n```')
    expect(out.html).toContain('lx-lif__cell')
    expect(out.html).toContain('lx-lif__clip')
  })
})

describe('erp (P6-07)', () => {
  const { cfg } = normalizeErp({ id: 'erp', trials: 100, noise: 10 })
  const all = trials(cfg)
  const err = (n: number) => {
    const a = average(all, n)
    const w = wave(cfg)
    return Math.sqrt(a.reduce((s, v, i) => s + (v - w[i]) ** 2, 0) / a.length)
  }

  it('averaging shrinks the noise about as 1/√n', () => {
    const r = err(1) / err(100)
    expect(r).toBeGreaterThan(6)
    expect(r).toBeLessThan(14)
  })

  it('is seeded: the build and the browser see the same trials', () => {
    expect(trials(cfg)[3]).toEqual(all[3])
  })

  it('checks its numbers', () => {
    const e = (raw: Record<string, unknown>) =>
      normalizeErp({ id: 'x', ...raw }).errors.join(' | ')
    expect(e({ trials: 1 })).toMatch(/trials must be/)
    expect(e({ peaks: [{ t: 900, a: 2 }] })).toMatch(/peaks\[0\]/)
    expect(e({ trials: 10, start: 20 })).toMatch(/start must be/)
  })

  it('renders a full plot and readout without JS', () => {
    const out = compile('```widget erp\nid: e\ntrials: 40\n```', 'fa')
    expect(out.issues).toEqual([])
    expect(out.html).toContain('lx-erp__avg')
    expect(out.html).toContain('P3')
    expect(out.html).toContain('میانگین ۴۰ کوشش')
  })
})
