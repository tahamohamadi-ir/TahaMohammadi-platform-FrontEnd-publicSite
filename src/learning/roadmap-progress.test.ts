import { describe, expect, it } from 'vitest'

import { empty, merge, normalize } from './progress'
import {
  coreProgress,
  nextStep,
  nodeState,
  type ReaderState,
} from './roadmap-progress'

describe('nodeState', () => {
  it('follows the linked lessons and the known mark', () => {
    const s = empty()
    expect(nodeState(s, 'r', 'n', ['c/a', 'c/b'])).toBe('todo')
    s.lessons['c/a'] = { seen: [0], done: false, quiz: {} }
    expect(nodeState(s, 'r', 'n', ['c/a', 'c/b'])).toBe('doing')
    s.lessons['c/a'].done = true
    s.lessons['c/b'] = { seen: [], done: true, quiz: {} }
    expect(nodeState(s, 'r', 'n', ['c/a', 'c/b'])).toBe('done')
    expect(nodeState(s, 'r', 'x', [])).toBe('todo')
    s.known = { r: { x: 1 } }
    expect(nodeState(s, 'r', 'x', [])).toBe('known')
  })
})

describe('nextStep', () => {
  const order = [
    { id: 'a', importance: 'core', requires: [] },
    { id: 'opt', importance: 'optional', requires: [] },
    { id: 'b', importance: 'core', requires: ['a'] },
    { id: 'c1', importance: 'choice', choice: 'g', requires: ['b'] },
    { id: 'c2', importance: 'choice', choice: 'g', requires: ['b'] },
    { id: 'd', importance: 'core', requires: [] },
  ]
  const states =
    (done: string[]) =>
    (id: string): ReaderState =>
      done.includes(id) ? 'done' : 'todo'

  it('suggests the first open core step whose requirements are met', () => {
    expect(nextStep(order, states([]))).toBe('a')
    expect(nextStep(order, states(['a']))).toBe('b')
    expect(nextStep(order, states(['a', 'b']))).toBe('c1')
  })

  it('counts a choice group as done when one of it is done', () => {
    expect(nextStep(order, states(['a', 'b', 'c2']))).toBe('d')
    expect(nextStep(order, states(['a', 'b', 'c2', 'd']))).toBeNull()
    expect(coreProgress(order, states(['a', 'b', 'c2']))).toBeCloseTo(3 / 4)
  })

  it('falls back to the first open step when nothing is unblocked', () => {
    const blocked = [
      { id: 'x', importance: 'core', requires: ['y'] },
      { id: 'y', importance: 'optional', requires: [] },
    ]
    expect(nextStep(blocked, () => 'todo')).toBe('x')
  })
})

describe('known marks in the store', () => {
  it('survive normalize and merge, keeping the earliest time', () => {
    const a = normalize({ v: 2, known: { r: { n: 5, bad: 'x' } } })!
    expect(a.known).toEqual({ r: { n: 5 } })
    const b = empty()
    b.known = { r: { n: 3, m: 9 }, s: { k: 1 } }
    expect(merge(a, b).known).toEqual({ r: { n: 3, m: 9 }, s: { k: 1 } })
  })
})
