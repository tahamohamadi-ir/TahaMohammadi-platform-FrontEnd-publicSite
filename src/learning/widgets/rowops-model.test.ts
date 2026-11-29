import { describe, expect, it } from 'vitest'
import {
  Frac,
  apply,
  determinant,
  detFactor,
  isRef,
  isRref,
  opLabel,
  parseOp,
  toMatrix,
} from './rowops-model'

describe('Frac', () => {
  it('reduces and parses fractions exactly', () => {
    expect(String(Frac.of('2/4'))).toBe('1/2')
    expect(String(Frac.of(0.25))).toBe('1/4')
    expect(String(Frac.of('−3'))).toBe('-3')
    expect(String(new Frac(1, 3).add(new Frac(1, 6)))).toBe('1/2')
  })
})

describe('row operations', () => {
  const m = toMatrix([
    [2, 4],
    [1, 3],
  ])

  it('applies swap, scale and add', () => {
    const a = apply(m, parseOp('swap 1 2', 2))
    expect(a.map((r) => r.map(String))).toEqual([
      ['1', '3'],
      ['2', '4'],
    ])
    const b = apply(a, parseOp('add 2 1 -2', 2))
    expect(b[1].map(String)).toEqual(['0', '-2'])
    const c = apply(b, parseOp('scale 2 -1/2', 2))
    expect(c[1].map(String)).toEqual(['0', '1'])
    expect(isRef(c)).toBe(true)
    expect(isRref(c)).toBe(false)
    const d = apply(c, parseOp('add 1 2 -3', 2))
    expect(isRref(d)).toBe(true)
  })

  it('tracks the determinant factor', () => {
    expect(String(determinant(m))).toBe('2')
    const op = parseOp('scale 1 1/2', 2)
    const after = apply(m, op)
    expect(String(determinant(after))).toBe(
      String(detFactor(op).mul(determinant(m))),
    )
    expect(String(detFactor(parseOp('swap 1 2', 2)))).toBe('-1')
  })

  it('rejects bad operations and labels good ones', () => {
    expect(() => parseOp('swap 1 1', 2)).toThrow()
    expect(() => parseOp('scale 1 0', 2)).toThrow()
    expect(() => parseOp('add 3 1 2', 2)).toThrow()
    expect(opLabel(parseOp('add 2 1 -2', 2))).toBe('R2 ← R2 − 2·R1')
  })
})
