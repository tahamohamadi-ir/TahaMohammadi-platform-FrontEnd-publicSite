/**
 * Small arithmetic expressions for `tangle`, `plot` and `formula`
 * (Learning v2 P3-03, P6-04). A hand-written parser: numbers, names,
 * + - * / ^, parentheses and a fixed set of functions. No eval, no Function.
 */

export type Expr =
  | { k: 'n'; v: number }
  | { k: 'v'; name: string }
  | { k: 'u'; e: Expr }
  | { k: 'b'; op: '+' | '-' | '*' | '/' | '^'; a: Expr; b: Expr }
  | { k: 'f'; name: string; args: Expr[] }

export class ExprError extends Error {}

const FUNCS: Record<string, [number, number, (...a: number[]) => number]> = {
  abs: [1, 1, Math.abs],
  sqrt: [1, 1, Math.sqrt],
  round: [1, 1, Math.round],
  floor: [1, 1, Math.floor],
  ceil: [1, 1, Math.ceil],
  sin: [1, 1, Math.sin],
  cos: [1, 1, Math.cos],
  tan: [1, 1, Math.tan],
  exp: [1, 1, Math.exp],
  log: [1, 1, Math.log],
  min: [1, 8, Math.min],
  max: [1, 8, Math.max],
}

const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E }

type Tok = { t: 'num' | 'name' | 'op'; v: string }

function lex(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) {
      i++
      continue
    }
    const n = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i))
    if (n) {
      out.push({ t: 'num', v: n[1] })
      i += n[1].length
      continue
    }
    const w = /^[A-Za-z_]\w*/.exec(src.slice(i))
    if (w) {
      out.push({ t: 'name', v: w[0] })
      i += w[0].length
      continue
    }
    if ('+-*/^(),'.includes(c)) {
      out.push({ t: 'op', v: c })
      i++
      continue
    }
    throw new ExprError(`unexpected '${c}'`)
  }
  return out
}

export function parseExpr(src: string): Expr {
  if (typeof src !== 'string' || !src.trim()) throw new ExprError('empty')
  if (src.length > 400) throw new ExprError('too long')
  const toks = lex(src)
  let p = 0
  const peek = () => toks[p]
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExprError(`expected '${v}'`)
    p++
  }
  const sum = (): Expr => {
    let a = product()
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v as '+' | '-'
      a = { k: 'b', op, a, b: product() }
    }
    return a
  }
  const product = (): Expr => {
    let a = unary()
    while (isOp('*') || isOp('/')) {
      const op = toks[p++].v as '*' | '/'
      a = { k: 'b', op, a, b: unary() }
    }
    return a
  }
  const unary = (): Expr => {
    if (isOp('-')) {
      p++
      return { k: 'u', e: unary() }
    }
    if (isOp('+')) {
      p++
      return unary()
    }
    return power()
  }
  const power = (): Expr => {
    const a = atom()
    if (isOp('^')) {
      p++
      return { k: 'b', op: '^', a, b: unary() }
    }
    return a
  }
  const atom = (): Expr => {
    const tok = peek()
    if (!tok) throw new ExprError('unexpected end')
    if (tok.t === 'num') {
      p++
      return { k: 'n', v: Number(tok.v) }
    }
    if (tok.t === 'name') {
      p++
      if (isOp('(')) {
        const f = FUNCS[tok.v]
        if (!f) throw new ExprError(`unknown function '${tok.v}'`)
        p++
        const args: Expr[] = [sum()]
        while (isOp(',')) {
          p++
          args.push(sum())
        }
        expect(')')
        if (args.length < f[0] || args.length > f[1])
          throw new ExprError(`wrong number of arguments to '${tok.v}'`)
        return { k: 'f', name: tok.v, args }
      }
      if (tok.v in CONSTS) return { k: 'n', v: CONSTS[tok.v] }
      return { k: 'v', name: tok.v }
    }
    if (tok.v === '(') {
      p++
      const e = sum()
      expect(')')
      return e
    }
    throw new ExprError(`unexpected '${tok.v}'`)
  }
  const e = sum()
  if (p < toks.length) throw new ExprError(`unexpected '${toks[p].v}'`)
  return e
}

/** Variable names an expression reads. */
export function exprVars(e: Expr, out = new Set<string>()): Set<string> {
  if (e.k === 'v') out.add(e.name)
  else if (e.k === 'u') exprVars(e.e, out)
  else if (e.k === 'b') {
    exprVars(e.a, out)
    exprVars(e.b, out)
  } else if (e.k === 'f') e.args.forEach((a) => exprVars(a, out))
  return out
}

/** Value of an expression; NaN when a variable is missing or math fails. */
export function evalExpr(e: Expr, vars: Record<string, number>): number {
  switch (e.k) {
    case 'n':
      return e.v
    case 'v':
      return e.name in vars ? vars[e.name] : NaN
    case 'u':
      return -evalExpr(e.e, vars)
    case 'f':
      return FUNCS[e.name][2](...e.args.map((a) => evalExpr(a, vars)))
    case 'b': {
      const a = evalExpr(e.a, vars)
      const b = evalExpr(e.b, vars)
      if (e.op === '+') return a + b
      if (e.op === '-') return a - b
      if (e.op === '*') return a * b
      if (e.op === '/') return a / b
      return Math.pow(a, b)
    }
  }
}

/** Parse once and evaluate; throws ExprError on bad syntax. */
export function evaluate(src: string, vars: Record<string, number>): number {
  return evalExpr(parseExpr(src), vars)
}

/** Round for display: at most `digits` decimals, no trailing zeros. */
export function roundTo(n: number, digits = 2): number {
  const f = 10 ** digits
  return Math.round(n * f) / f
}
