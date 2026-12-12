import { describe, expect, it } from 'vitest'

import { ROADMAP } from './__fixtures__/roadmap-detail'
import { buildRoadmapIndex } from './roadmaps-content'

describe('buildRoadmapIndex', () => {
  const index = buildRoadmapIndex('en', [ROADMAP])

  it('indexes lessons reached by a lesson or chapter link', () => {
    expect(index.lessons.get('algebra/vectors')?.[0]).toMatchObject({
      roadmapSlug: 'maths-for-ai',
      nodeId: 'vectors',
      stageTitle: 'Linear algebra',
      href: '/en/roadmaps/maths-for-ai/#n-vectors',
    })
    expect(index.lessons.get('algebra/m2')?.[0].nodeId).toBe('matrices')
    // a whole-course link does not claim every lesson
    expect(index.lessons.get('calculus/a')).toBeUndefined()
  })

  it('indexes courses by any published link into them', () => {
    expect(index.courses.get('calculus')?.map((b) => b.nodeId)).toEqual([
      'calc',
    ])
    expect(index.courses.get('algebra')?.map((b) => b.nodeId)).toEqual([
      'vectors',
      'matrices',
    ])
    expect(index.courses.has('ml')).toBe(false)
  })

  it('lists required steps from another course as prerequisites', () => {
    const pre = index.prerequisites.get('algebra/vectors') ?? []
    expect(pre.map((p) => p.nodeId)).toEqual(['calc'])
    expect(pre[0].target).toEqual({
      title: 'calculus',
      href: '/en/x/calculus/',
    })
  })
})
