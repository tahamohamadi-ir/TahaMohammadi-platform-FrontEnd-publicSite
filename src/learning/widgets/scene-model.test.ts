import { describe, expect, it } from 'vitest'
import {
  normalizeScene,
  renderSceneSvg,
  sceneDefaults,
  sceneVars,
} from './scene-model'

const raw = {
  id: 's',
  w: 200,
  h: 100,
  params: { d: [1, 10, 1, 4] },
  time: { period: 4, still: 0.5 },
  items: [
    { circle: [50, 50, 'd*5'], fill: 1 },
    { line: [0, 0, 'd*10', 'sin(t*6)*10+50'], c: 2 },
    { text: [100, 90, 'd = {d|0}'] },
    { g: [{ rect: [0, 0, 10, 10], fill: 'skin' }], at: ['t*20', 0], scale: 2 },
    { curve: { x: 'u*100', y: '50+10*sin(u*6)', u: [0, 1], n: 20 } },
  ],
}

describe('scene model', () => {
  it('accepts a scene and draws it at the still time', () => {
    const { cfg, errors } = normalizeScene(raw, new Map())
    expect(errors).toEqual([])
    const svg = renderSceneSvg(cfg, sceneDefaults(cfg, new Map()))
    expect(svg).toContain('<circle cx="50" cy="50" r="20"')
    expect(svg).toContain('d = 4')
    expect(svg).toContain('translate(10 0) scale(2)')
    expect(svg).toContain('lx-sc-s-2')
    expect([...sceneVars(cfg)]).toEqual(['d'])
  })

  it('rejects unknown variables, bad colours and empty scenes', () => {
    expect(
      normalizeScene({ ...raw, items: [{ circle: [1, 1, 'zz'] }] }, new Map())
        .errors[0],
    ).toMatch(/unknown variable 'zz'/)
    expect(
      normalizeScene(
        { ...raw, items: [{ circle: [1, 1, 1], fill: 'pink' }] },
        new Map(),
      ).errors[0],
    ).toMatch(/colour 'pink'/)
    expect(normalizeScene({ id: 's' }, new Map()).errors).toContain(
      'scene needs items',
    )
  })

  it('allows u only inside curves', () => {
    expect(
      normalizeScene({ ...raw, items: [{ circle: [1, 1, 'u'] }] }, new Map())
        .errors[0],
    ).toMatch(/unknown variable 'u'/)
  })
})
