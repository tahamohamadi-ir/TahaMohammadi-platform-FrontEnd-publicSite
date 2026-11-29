import { describe, expect, it } from 'vitest'
import { eqText, solveLines } from './lines-model'

describe('lines model', () => {
  it('classifies the three cases', () => {
    expect(
      solveLines([
        [1, 1, 3],
        [1, -1, 1],
      ]),
    ).toEqual({ kind: 'one', x: 2, y: 1 })
    expect(
      solveLines([
        [1, 1, 3],
        [-1, -1, 1],
      ]).kind,
    ).toBe('none')
    expect(
      solveLines([
        [1, 1, 3],
        [-1, -1, -3],
      ]).kind,
    ).toBe('many')
  })
  it('writes equations the way they are written by hand', () => {
    expect(eqText([1, -1, 1])).toBe('x − y = 1')
    expect(eqText([2, 1, 4])).toBe('2x + y = 4')
    expect(eqText([0, -3, -1])).toBe('−3y = −1')
  })
})
