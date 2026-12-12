import { describe, expect, it } from 'vitest'

import { primaryNav, withRoadmapsLink } from './navigation'

describe('roadmaps navigation', () => {
  it('sits right after Education in the main menu', () => {
    const slugs = primaryNav.map((i) => i.slug)
    expect(slugs.indexOf('roadmaps')).toBe(slugs.indexOf('teaching') + 1)
  })

  it('is added to a CMS menu after Education unless already there', () => {
    const items = [
      { href: '/fa/about/', label: 'درباره', active: false },
      { href: '/fa/education/', label: 'آموزش', active: false },
      { href: '/fa/contact/', label: 'تماس', active: false },
    ]
    const out = withRoadmapsLink(items, 'fa', '/fa/roadmaps/x/')
    expect(out.map((i) => i.href)).toEqual([
      '/fa/about/',
      '/fa/education/',
      '/fa/roadmaps/',
      '/fa/contact/',
    ])
    expect(out[2]).toMatchObject({ label: 'نقشهٔ راه', active: true })
    expect(withRoadmapsLink(out, 'fa', '/fa/')).toHaveLength(4)
    expect(withRoadmapsLink([], 'fa', '/fa/')).toEqual([])
  })
})
