/**
 * Row operations with exact fractions (Learning v2 P3-04). Pure: shared by the
 * build-time fallback and the `<lx-rowops>` element.
 */

export class Frac {
  readonly n: number
  readonly d: number
  constructor(n: number, d = 1) {
    if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0)
      throw new RangeError('bad fraction')
    const sign = d < 0 ? -1 : 1
    const g = gcd(Math.abs(n), Math.abs(d)) || 1
    this.n = (sign * n) / g
    this.d = Math.abs(d) / g
  }
  static of(v: unknown): Frac {
    if (v instanceof Frac) return v
    if (typeof v === 'number') return Frac.fromNumber(v)
    const s = String(v ?? '')
      .trim()
      .replace(/[−–]/g, '-')
    const m = s.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/)
    if (m)
      return Frac.fromNumber(Number(m[1])).div(Frac.fromNumber(Number(m[2])))
    const n = Number(s)
    if (s === '' || !Number.isFinite(n))
      throw new RangeError(`not a number: ${s}`)
    return Frac.fromNumber(n)
  }
  static fromNumber(v: number): Frac {
    if (Number.isInteger(v)) return new Frac(v, 1)
    let d = 1
    while (!Number.isInteger(v * d) && d < 1e9) d *= 10
    return new Frac(Math.round(v * d), d)
  }
  add(o: Frac): Frac {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d)
  }
  mul(o: Frac): Frac {
    return new Frac(this.n * o.n, this.d * o.d)
  }
  div(o: Frac): Frac {
    return new Frac(this.n * o.d, this.d * o.n)
  }
  neg(): Frac {
    return new Frac(-this.n, this.d)
  }
  isZero(): boolean {
    return this.n === 0
  }
  isOne(): boolean {
    return this.n === 1 && this.d === 1
  }
  toString(): string {
    return this.d === 1 ? String(this.n) : `${this.n}/${this.d}`
  }
  valueOf(): number {
    return this.n / this.d
  }
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b]
  return a
}

export type Matrix = Frac[][]
export type RowOp =
  | { op: 'swap'; i: number; j: number }
  | { op: 'scale'; i: number; k: Frac }
  | { op: 'add'; i: number; j: number; k: Frac }

export const MAX_SIZE = 4

export function toMatrix(raw: unknown): Matrix {
  if (!Array.isArray(raw) || !raw.length) throw new RangeError('matrix needed')
  const rows = raw.map((r) => {
    if (!Array.isArray(r)) throw new RangeError('rows must be lists')
    return r.map((v) => Frac.of(v))
  })
  const cols = rows[0].length
  if (
    rows.length > MAX_SIZE ||
    cols > MAX_SIZE + 1 ||
    cols === 0 ||
    rows.some((r) => r.length !== cols)
  )
    throw new RangeError('matrix must be rectangular, at most 4 rows')
  return rows
}

/** `swap 1 2`, `scale 2 1/3`, `add 3 1 -2` (R3 ← R3 + (−2)·R1); rows 1-based. */
export function parseOp(text: string, rows: number): RowOp {
  const p = text.trim().split(/\s+/)
  const row = (s: string | undefined) => {
    const r = Number(s)
    if (!Number.isInteger(r) || r < 1 || r > rows)
      throw new RangeError(`bad row in '${text}'`)
    return r - 1
  }
  if (p[0] === 'swap' && p.length === 3) {
    const i = row(p[1]),
      j = row(p[2])
    if (i === j) throw new RangeError(`swap needs two rows: '${text}'`)
    return { op: 'swap', i, j }
  }
  if (p[0] === 'scale' && p.length === 3) {
    const k = Frac.of(p[2])
    if (k.isZero()) throw new RangeError(`scale by zero: '${text}'`)
    return { op: 'scale', i: row(p[1]), k }
  }
  if (p[0] === 'add' && p.length === 4) {
    const i = row(p[1]),
      j = row(p[2])
    if (i === j) throw new RangeError(`add needs two rows: '${text}'`)
    return { op: 'add', i, j, k: Frac.of(p[3]) }
  }
  throw new RangeError(`unknown operation '${text}'`)
}

export function apply(m: Matrix, op: RowOp): Matrix {
  const out = m.map((r) => r.slice())
  if (op.op === 'swap') [out[op.i], out[op.j]] = [out[op.j], out[op.i]]
  else if (op.op === 'scale') out[op.i] = out[op.i].map((v) => v.mul(op.k))
  else out[op.i] = out[op.i].map((v, c) => v.add(op.k.mul(m[op.j][c])))
  return out
}

/** det(after) = factor · det(before). */
export function detFactor(op: RowOp): Frac {
  if (op.op === 'swap') return new Frac(-1)
  if (op.op === 'scale') return op.k
  return new Frac(1)
}

export function changedRows(op: RowOp): number[] {
  return op.op === 'swap' ? [op.i, op.j] : [op.i]
}

function leading(row: Frac[]): number {
  const i = row.findIndex((v) => !v.isZero())
  return i < 0 ? Infinity : i
}

/** Row echelon form: zero rows last, each leading entry right of the one above. */
export function isRef(m: Matrix): boolean {
  let prev = -1
  let zeroSeen = false
  for (const row of m) {
    const l = leading(row)
    if (l === Infinity) {
      zeroSeen = true
      continue
    }
    if (zeroSeen || l <= prev) return false
    prev = l
  }
  return true
}

/** Reduced row echelon form: REF, leading 1s, zeros above and below them. */
export function isRref(m: Matrix): boolean {
  if (!isRef(m)) return false
  for (let r = 0; r < m.length; r++) {
    const l = leading(m[r])
    if (l === Infinity) continue
    if (!m[r][l].isOne()) return false
    for (let k = 0; k < m.length; k++)
      if (k !== r && !m[k][l].isZero()) return false
  }
  return true
}

/** Determinant by elimination (square matrices only). */
export function determinant(m: Matrix): Frac {
  const n = m.length
  if (m.some((r) => r.length !== n))
    throw new RangeError('square matrix needed')
  let a = m.map((r) => r.slice())
  let det = new Frac(1)
  for (let c = 0; c < n; c++) {
    const p = a.findIndex((r, i) => i >= c && !r[c].isZero())
    if (p < 0) return new Frac(0)
    if (p !== c) {
      a = apply(a, { op: 'swap', i: p, j: c })
      det = det.neg()
    }
    det = det.mul(a[c][c])
    for (let r = c + 1; r < n; r++)
      if (!a[r][c].isZero())
        a = apply(a, { op: 'add', i: r, j: c, k: a[r][c].div(a[c][c]).neg() })
  }
  return det
}

export function opLabel(op: RowOp): string {
  const R = (i: number) => `R${i + 1}`
  if (op.op === 'swap') return `${R(op.i)} ↔ ${R(op.j)}`
  if (op.op === 'scale') return `${R(op.i)} ← ${op.k}·${R(op.i)}`
  const k = op.k.valueOf() < 0 ? `− ${op.k.neg()}` : `+ ${op.k}`
  return `${R(op.i)} ← ${R(op.i)} ${k}·${R(op.j)}`
}

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Matrix as an LTR table; `augment` draws a bar before the last column. */
export function matrixHtml(
  m: Matrix,
  changed: number[] = [],
  augment = false,
): string {
  const cols = m[0]?.length ?? 0
  return `<table class="lx-mat${augment ? ' lx-mat--aug' : ''}" dir="ltr"><tbody>${m
    .map(
      (row, r) =>
        `<tr${changed.includes(r) ? ' class="is-changed"' : ''}><th scope="row">R${r + 1}</th>${row
          .map(
            (v, c) =>
              `<td${augment && c === cols - 1 ? ' class="lx-mat__aug"' : ''}>${escHtml(String(v))}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`
}
