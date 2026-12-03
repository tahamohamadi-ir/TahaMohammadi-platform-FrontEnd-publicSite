import { describe, expect, it } from 'vitest'
import { applyLearningCopy } from './learning-copy'
import { learningStrings } from './strings'

describe('learning copy from the CMS (P2-03)', () => {
  it('overrides known keys only, and never with empty text', () => {
    const t = structuredClone(learningStrings.en)
    const n = applyLearningCopy(t, {
      'learning.intuition': 'Picture it',
      'learning.definition': '   ',
      'learning.noSuchKey': 'x',
      'home.title': 'not ours',
      'learning.stepOf': 42,
    })
    expect(n).toBe(1)
    expect(t.intuition).toBe('Picture it')
    expect(t.definition).toBe(learningStrings.en.definition)
    expect('noSuchKey' in t).toBe(false)
  })
})
