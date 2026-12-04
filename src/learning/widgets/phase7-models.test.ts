import { describe, expect, it } from 'vitest'
import { compileLmd } from '../../lib/learning/lmd'
import {
  atlasIds,
  centre,
  normalizeBrainmap,
  renderBrainmapSvg,
} from './brainmap-model'
import {
  rateAt,
  rheobase,
  initialLif,
  normalizeLif,
  simulate,
} from './lif-model'
import {
  alias,
  analyse,
  bandPower,
  initialState,
  normalizeSignal,
  strongestBand,
} from './signal-model'

const compile = (body: string, locale: 'fa' | 'en' = 'en') => {
  const out = compileLmd(`## S\n\n${body}\n`, { locale, glossaryHref: '/g/' })
  return { ...out, html: out.steps.map((s) => s.html + s.stageHtml).join('') }
}

describe('brainmap (P6-07)', () => {
  it('knows the lateral, medial and 10–20 atlases', () => {
    expect(atlasIds('lateral')).toEqual(
      expect.arrayContaining(['frontal', 'v1', 'it', 'ppc', 'broca']),
    )
    expect(atlasIds('medial')).toEqual(
      expect.arrayContaining(['thalamus', 'corpus-callosum', 'hippocampus']),
    )
    expect(atlasIds('eeg1020')).toEqual(
      expect.arrayContaining(['Fp1', 'Cz', 'O2', 'T3', 'A1']),
    )
  })

  it('puts the 10–20 sites where the system says', () => {
    const [cx, cy] = centre('eeg1020', 'Cz')
    const [fx, fy] = centre('eeg1020', 'Fz')
    const [c3x] = centre('eeg1020', 'C3')
    const [c4x] = centre('eeg1020', 'C4')
    expect(fx).toBe(cx)
    expect(fy).toBeLessThan(cy) // frontal is towards the nose (up)
    expect(c3x).toBeLessThan(cx) // odd numbers on the left
    expect(c4x).toBeGreaterThan(cx)
    expect(centre('eeg1020', 'T3')).toEqual(centre('eeg1020', 'T7'))
  })

  it('rejects unknown regions, unlabelled areas and bad answers', () => {
    const bad = normalizeBrainmap({
      id: 'b',
      regions: [{ id: 'frontal', label: 'F' }, 'nowhere', { id: 'v1' }],
      mode: 'quiz',
      questions: [{ prompt: '?', answer: 'parietal' }],
    }).errors.join(' | ')
    expect(bad).toMatch(/unknown region 'nowhere'/)
    expect(bad).toMatch(/region 'v1' needs a label/)
    expect(bad).toMatch(/answer that names a listed region/)
  })

  it('accepts old 10–20 names and lists every site by default', () => {
    const { cfg, errors } = normalizeBrainmap({
      id: 'e',
      view: 'eeg1020',
      mode: 'quiz',
      questions: [{ prompt: 'left temporal', answer: 'T3' }],
    })
    expect(errors).toEqual([])
    expect(cfg.regions).toHaveLength(19)
    expect(cfg.questions[0].answer).toEqual(['T7'])
  })

  it('renders without JS: labels in explore, hidden names in quiz', () => {
    const explore = compile(
      '```widget brainmap\nid: b1\nregions:\n  - { id: occipital, label: "Occipital", note: "vision" }\narrows:\n  - { from: v1, to: it, label: "what" }\n```',
    )
    expect(explore.issues).toEqual([])
    expect(explore.html).toContain('data-region="occipital"')
    expect(explore.html).toContain('<dd>vision</dd>')
    expect(explore.html).toContain('lx-bm__arrow')
    const quiz = compile(
      '```widget brainmap\nid: b2\nmode: quiz\nregions:\n  - { id: occipital, label: "Occipital" }\n  - { id: frontal, label: "Frontal" }\nquestions:\n  - { prompt: "Vision?", answer: occipital }\n```',
    )
    expect(quiz.issues).toEqual([])
    expect(quiz.quizzes).toEqual([
      { id: 'b2', type: 'brainmap', points: 1, tags: [] },
    ])
    // The answer is behind a <details>, not in the figure's tooltip.
    expect(quiz.html).toMatch(/<title><\/title><polygon/)
    expect(quiz.html).toContain('<summary>Answer</summary><p>Occipital</p>')
  })

  it('draws small areas over the lobes so they stay clickable', () => {
    const { cfg } = normalizeBrainmap({
      id: 'o',
      regions: [
        { id: 'broca', label: 'B' },
        { id: 'frontal', label: 'F' },
      ],
    })
    const svg = renderBrainmapSvg(cfg)
    expect(svg.indexOf('data-region="frontal"')).toBeLessThan(
      svg.indexOf('data-region="broca"'),
    )
  })
})

describe('signal (P6-07)', () => {
  const base = {
    id: 's',
    components: [
      { f: 10, a: 2 },
      { f: 20, a: 1 },
    ],
  }

  it('finds each sine at its frequency with its amplitude', () => {
    const { cfg, errors } = normalizeSignal(base)
    expect(errors).toEqual([])
    const a = analyse(cfg, initialState(cfg))
    expect(a.spectrum[Math.round(10 / a.df)]).toBeCloseTo(2, 1)
    expect(a.spectrum[Math.round(20 / a.df)]).toBeCloseTo(1, 1)
    expect(strongestBand(a)).toBe('alpha')
  })

  it('a band filter keeps only that band', () => {
    const { cfg } = normalizeSignal({ ...base, filter: 'beta' })
    const st = initialState(cfg)
    const a = analyse(cfg, st)
    expect(a.spectrum[Math.round(10 / a.df)]).toBeLessThan(1e-9)
    expect(a.spectrum[Math.round(20 / a.df)]).toBeCloseTo(1, 1)
    expect(strongestBand(a)).toBe('beta')
  })

  it('the notch removes mains hum and leaves the rest', () => {
    const { cfg } = normalizeSignal({
      ...base,
      artifacts: ['line'],
      filter: 'notch',
    })
    const a = analyse(cfg, initialState(cfg))
    expect(a.spectrum[Math.round(50 / a.df)]).toBeLessThan(1e-9)
    const off = analyse(cfg, { ...initialState(cfg), filter: 'none' })
    expect(off.spectrum[Math.round(50 / off.df)]).toBeGreaterThan(0.5)
  })

  it('a blink puts its power in delta', () => {
    const { cfg } = normalizeSignal({
      id: 'b',
      components: [{ f: 10, a: 1 }],
      artifacts: ['blink'],
    })
    const p = bandPower(analyse(cfg, initialState(cfg)))
    expect(p.delta).toBeGreaterThan(p.alpha)
  })

  it('aliasing folds frequencies above half the sampling rate', () => {
    expect(alias(10, 12)).toBe(2)
    expect(alias(10, 25)).toBe(10)
    expect(alias(50, 60)).toBe(10)
  })

  it('is deterministic (same noise at build and in the browser)', () => {
    const { cfg } = normalizeSignal({ ...base, noise: 1 })
    expect(analyse(cfg, initialState(cfg)).raw).toEqual(
      analyse(cfg, initialState(cfg)).raw,
    )
  })

  it('rejects what it cannot draw', () => {
    const e = (raw: Record<string, unknown>) =>
      normalizeSignal({ id: 'x', ...raw }).errors.join(' | ')
    expect(e({})).toMatch(/components/)
    expect(e({ components: [{ f: 200 }] })).toMatch(/0..120/)
    expect(e({ ...base, filter: 'mu' })).toMatch(/filter must be/)
    expect(e({ ...base, controls: ['sampling'] })).toMatch(/sampling control/)
    expect(e({ ...base, artifacts: ['sneeze'] })).toMatch(/unknown artifact/)
  })

  it('renders both views and a components table without JS', () => {
    const out = compile(
      '```widget signal\nid: s1\ncomponents:\n  - { f: 10, a: 2, label: "alpha" }\nbands: true\n```',
      'fa',
    )
    expect(out.issues).toEqual([])
    expect(out.html).toContain('<lx-signal')
    expect(out.html.match(/<svg class="lx-sg__svg"/g)).toHaveLength(2)
    expect(out.html).toContain('آلفا')
    expect(out.html).toContain('قوی‌ترین باند')
  })
})

describe('lif (P6-07)', () => {
  const cfg = normalizeLif({ id: 'n' }).cfg

  it('stays silent below the rheobase and fires above it', () => {
    expect(rheobase(cfg, initialLif(cfg))).toBeCloseTo(1.5)
    const low = simulate(cfg, { ...initialLif(cfg), current: 1.4 })
    expect(low.spikes).toEqual([])
    expect(low.vinf).toBe(-56)
    const high = simulate(cfg, { ...initialLif(cfg), current: 3 })
    expect(high.spikes.length).toBeGreaterThan(5)
  })

  it('the simulated rate matches the analytic f–I curve', () => {
    const st = { ...initialLif(cfg), current: 2.5 }
    const run = simulate(cfg, { ...st })
    const isi = run.spikes[2] - run.spikes[1]
    expect(1000 / isi).toBeCloseTo(rateAt(cfg, st, 2.5), -1)
    expect(rateAt(cfg, st, 1)).toBe(0)
  })

  it('a longer time constant fires later and slower', () => {
    const a = simulate(cfg, { ...initialLif(cfg), current: 3, tau: 10 })
    const b = simulate(cfg, { ...initialLif(cfg), current: 3, tau: 30 })
    expect(b.spikes[0]).toBeGreaterThan(a.spikes[0])
    expect(b.spikes.length).toBeLessThan(a.spikes.length)
  })

  it('a step input fires only while it is on', () => {
    const c = normalizeLif({ id: 's', input: 'step', current: 3 }).cfg
    const run = simulate(c, initialLif(c))
    expect(run.spikes.every((t) => t >= 50 && t < 160)).toBe(true)
  })

  it('checks its numbers', () => {
    const e = (raw: Record<string, unknown>) =>
      normalizeLif({ id: 'x', ...raw }).errors.join(' | ')
    expect(e({ vth: -80 })).toMatch(/above vrest/)
    expect(e({ current: 9 })).toMatch(/inside range/)
    expect(e({ controls: ['gain'] })).toMatch(/unknown control/)
  })

  it('renders a trace, an f–I curve and a readout without JS', () => {
    const out = compile('```widget lif\nid: l1\ncurrent: 1\nfi: true\n```')
    expect(out.issues).toEqual([])
    expect(out.html).toContain('lx-lif__v')
    expect(out.html).toContain('lx-lif__fi')
    expect(out.html).toContain('No spikes')
  })
})
