import { describe, expect, it } from 'vitest'
import { ExprError, evaluate, exprVars, parseExpr, roundTo } from './expr'

describe('expr', () => {
  it('follows precedence and associativity', () => {
    expect(evaluate('1 + 2 * 3', {})).toBe(7)
    expect(evaluate('(1 + 2) * 3', {})).toBe(9)
    expect(evaluate('2 ^ 3 ^ 2', {})).toBe(512)
    expect(evaluate('-x^2', { x: 3 })).toBe(-9)
    expect(evaluate('2^-1', {})).toBe(0.5)
    expect(evaluate('10 - 4 - 3', {})).toBe(3)
    expect(evaluate('12 / 3 / 2', {})).toBe(2)
  })
  it('knows functions and constants', () => {
    expect(evaluate('max(1, k, 3)', { k: 7 })).toBe(7)
    expect(evaluate('abs(-2) + sqrt(16)', {})).toBe(6)
    expect(roundTo(evaluate('cos(pi)', {}))).toBe(-1)
    expect(evaluate('round(2.6)', {})).toBe(3)
  })
  it('reads variables and reports missing ones as NaN', () => {
    expect(evaluate('a*x+b', { a: 2, x: 3, b: 1 })).toBe(7)
    expect(evaluate('a + 1', {})).toBeNaN()
    expect([...exprVars(parseExpr('a*x^2 + max(b, pi)'))].sort()).toEqual([
      'a',
      'b',
      'x',
    ])
  })
  it('rejects bad input without evaluating code', () => {
    for (const bad of [
      '',
      '1 +',
      '(1',
      'foo(1)',
      'max()',
      'sqrt(1, 2)',
      'alert`1`',
      'x; y',
      '2 x',
      'constructor.constructor',
    ])
      expect(() => parseExpr(bad), bad).toThrow(ExprError)
  })
  it('rounds for display', () => {
    expect(roundTo(1 / 3)).toBe(0.33)
    expect(roundTo(2.5, 0)).toBe(3)
  })
})
