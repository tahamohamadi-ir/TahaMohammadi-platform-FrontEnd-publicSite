/**
 * `cofactor` widget model (Learning v2 P6-02): Laplace expansion along any row
 * or column, with the checkerboard signs, the minors and the running sum.
 * Pure; the same HTML is rendered at build time and after each choice.
 */
import { determinant, Frac, toMatrix, type Matrix } from './rowops-model'
import { sub } from './matmul-model'

export interface CofactorConfig {
  id: string
  matrix: string[][]
  along: Line
}

export interface Line {
  kind: 'r' | 'c'
  k: number
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const fmt = (t: string, v: Record<string, string | number>) =>
  (t ?? '').replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''))

export function toFrac(m: string[][]): Matrix {
  return m.map((r) => r.map((v) => Frac.of(v)))
}

export function zeros(m: Matrix, line: Line): number {
  const n = m.length
  let z = 0
  for (let i = 0; i < n; i++) {
    const v = line.kind === 'r' ? m[line.k][i] : m[i][line.k]
    if (v.isZero()) z++
  }
  return z
}

/** The row or column with the most zeros (first row on a tie). */
export function bestLine(m: Matrix): Line {
  let best: Line = { kind: 'r', k: 0 }
  let most = -1
  for (const kind of ['r', 'c'] as const)
    for (let k = 0; k < m.length; k++) {
      const z = zeros(m, { kind, k })
      if (z > most) {
        most = z
        best = { kind, k }
      }
    }
  return best
}

export function parseLine(v: unknown, n: number): Line | null {
  const m = /^([rc])(\d)$/i.exec(String(v ?? '').trim())
  if (!m) return null
  const k = Number(m[2]) - 1
  return k >= 0 && k < n ? { kind: m[1].toLowerCase() as 'r' | 'c', k } : null
}

export function normalizeCofactor(
  raw: Record<string, unknown>,
): CofactorConfig {
  const m = toMatrix(raw.matrix)
  if (m.length < 2 || m.some((r) => r.length !== m.length))
    throw new RangeError('cofactor needs a square matrix, 2×2 to 4×4')
  const along =
    raw.along === undefined || raw.along === 'best'
      ? bestLine(m)
      : parseLine(raw.along, m.length)
  if (!along) throw new RangeError("along must be 'best', r1..r4 or c1..c4")
  return {
    id: String(raw.id ?? ''),
    matrix: m.map((r) => r.map(String)),
    along,
  }
}

export function minor(m: Matrix, i: number, j: number): Matrix {
  return m.filter((_, r) => r !== i).map((row) => row.filter((_, c) => c !== j))
}

export interface Term {
  i: number
  j: number
  sign: 1 | -1
  a: Frac
  minorDet: Frac
  value: Frac
}

export function terms(m: Matrix, line: Line): Term[] {
  return m.map((_, k) => {
    const i = line.kind === 'r' ? line.k : k
    const j = line.kind === 'r' ? k : line.k
    const sign = (i + j) % 2 ? -1 : 1
    const a = m[i][j]
    const minorDet = determinant(minor(m, i, j))
    const v = a.mul(minorDet)
    return { i, j, sign, a, minorDet, value: sign < 0 ? v.neg() : v }
  })
}

const paren = (f: Frac) => (f.n < 0 ? `(${f})` : String(f))

function mini(m: Matrix, i: number, j: number): string {
  return (
    `<table class="lx-mat lx-mat--plain lx-cof__mini" dir="ltr" aria-hidden="true"><tbody>` +
    m
      .map(
        (row, r) =>
          `<tr>${row
            .map((v, c) => {
              const cls =
                r === i && c === j
                  ? 'is-pivot'
                  : r === i || c === j
                    ? 'is-out'
                    : ''
              return `<td${cls ? ` class="${cls}"` : ''}>${esc(String(v))}</td>`
            })
            .join('')}</tr>`,
      )
      .join('') +
    `</tbody></table>`
  )
}

/** Signs grid: + − + / − + − / … */
export function signsHtml(n: number, line: Line): string {
  let rows = ''
  for (let i = 0; i < n; i++) {
    rows += '<tr>'
    for (let j = 0; j < n; j++) {
      const on = line.kind === 'r' ? i === line.k : j === line.k
      rows += `<td${on ? ' class="is-on"' : ''}>${(i + j) % 2 ? '−' : '+'}</td>`
    }
    rows += '</tr>'
  }
  return `<table class="lx-mat lx-mat--plain lx-cof__signs" dir="ltr"><tbody>${rows}</tbody></table>`
}

/** The expansion along one line: every term and the total. */
export function expansionHtml(
  cfg: CofactorConfig,
  line: Line,
  t: Record<string, string>,
  digits: (n: number) => string = String,
): string {
  const m = toFrac(cfg.matrix)
  const ts = terms(m, line)
  const name =
    line.kind === 'r'
      ? fmt(t.cofRow, { n: digits(line.k + 1) })
      : fmt(t.cofCol, { n: digits(line.k + 1) })
  const items = ts
    .map((x) => {
      const idx = `${sub(x.i + 1)}${sub(x.j + 1)}`
      const text = x.a.isZero()
        ? `a${idx} = 0`
        : `${x.sign < 0 ? '−' : '+'} a${idx}·M${idx} = ${x.sign < 0 ? '−' : '+'}${paren(x.a)}·${paren(x.minorDet)} = ${x.value}`
      return (
        `<li class="${x.a.isZero() ? 'is-zero' : ''}">${mini(m, x.i, x.j)}` +
        `<p dir="ltr">${esc(text)}</p>` +
        (x.a.isZero()
          ? `<span class="lx-label">${esc(t.cofSkip)}</span>`
          : '') +
        `</li>`
      )
    })
    .join('')
  const total = ts.reduce((s, x) => s.add(x.value), new Frac(0))
  const sum = ts
    .filter((x) => !x.a.isZero())
    .map((x, k) =>
      k === 0
        ? String(x.value)
        : x.value.n < 0
          ? `− ${x.value.neg()}`
          : `+ ${x.value}`,
    )
    .join(' ')
  return (
    `<p class="lx-cof__title">${esc(fmt(t.cofAlongLine, { line: name }))}</p>` +
    `<div class="lx-cof__signbox">${signsHtml(m.length, line)}</div>` +
    `<ol class="lx-cof__terms">${items}</ol>` +
    `<p class="lx-cof__total" dir="ltr">det = ${esc(sum || '0')} = <strong>${total}</strong></p>`
  )
}
