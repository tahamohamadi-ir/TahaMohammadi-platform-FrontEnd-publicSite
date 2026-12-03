/**
 * `matmul` widget model (Learning v2 P6-01): row × column, exact fractions.
 * Pure; the build renders the full view and the element only adds highlights,
 * the explanation line and (with `fill`) answer boxes.
 */
import { Frac, toMatrix, type Matrix } from './rowops-model'

export interface MatmulConfig {
  id: string
  a: string[][]
  b: string[][]
  names: [string, string]
  fill: boolean
}

const SUB = '₀₁₂₃₄₅₆₇₈₉'
export const sub = (n: number) =>
  String(n)
    .split('')
    .map((d) => SUB[Number(d)])
    .join('')

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

export function normalizeMatmul(raw: Record<string, unknown>): MatmulConfig {
  const a = toMatrix(raw.a)
  const b = toMatrix(raw.b)
  if (a[0].length !== b.length)
    throw new RangeError(
      `columns of a (${a[0].length}) must equal rows of b (${b.length})`,
    )
  if (a[0].length > 4 || b[0].length > 4)
    throw new RangeError('at most 4 columns')
  const names = Array.isArray(raw.names) ? raw.names.map(String) : []
  return {
    id: String(raw.id ?? ''),
    a: a.map((r) => r.map(String)),
    b: b.map((r) => r.map(String)),
    names: [names[0] || 'A', names[1] || 'B'],
    fill: raw.fill === true,
  }
}

const frac = (m: string[][]): Matrix => m.map((r) => r.map((v) => Frac.of(v)))

export function product(cfg: MatmulConfig): Matrix {
  const a = frac(cfg.a)
  const b = frac(cfg.b)
  return a.map((row) =>
    b[0].map((_, j) =>
      row.reduce((s, v, k) => s.add(v.mul(b[k][j])), new Frac(0)),
    ),
  )
}

const paren = (f: Frac) => (f.n < 0 ? `(${f})` : String(f))

/** `c₂₁ = 3·1 + 4·0 = 3` for entry (i, j), zero-based. */
export function explain(cfg: MatmulConfig, i: number, j: number): string {
  const a = frac(cfg.a)
  const b = frac(cfg.b)
  const terms = a[i].map((v, k) => `${paren(v)}·${paren(b[k][j])}`)
  return `c${sub(i + 1)}${sub(j + 1)} = ${terms.join(' + ')} = ${product(cfg)[i][j]}`
}

function table(m: string[][], role: 'a' | 'b' | 'c', name: string): string {
  return (
    `<table class="lx-mat lx-mat--plain lx-mm__${role}" dir="ltr" aria-label="${esc(name)}"><tbody>` +
    m
      .map(
        (row, r) =>
          `<tr>${row
            .map(
              (v, c) =>
                `<td data-r="${r}" data-c="${c}">${
                  role === 'c'
                    ? `<button type="button" class="lx-mm__cell" data-r="${r}" data-c="${c}">${esc(v)}</button>`
                    : esc(v)
                }</td>`,
            )
            .join('')}</tr>`,
      )
      .join('') +
    `</tbody></table>`
  )
}

/** The three matrices `A · B = C`, as built at build time. */
export function matmulHtml(cfg: MatmulConfig): string {
  const c = product(cfg).map((r) => r.map(String))
  const [an, bn] = cfg.names
  return (
    `<div class="lx-mm__row" dir="ltr">` +
    `<figure><figcaption>${esc(an)}</figcaption>${table(cfg.a, 'a', an)}</figure>` +
    `<span class="lx-mm__op" aria-hidden="true">×</span>` +
    `<figure><figcaption>${esc(bn)}</figcaption>${table(cfg.b, 'b', bn)}</figure>` +
    `<span class="lx-mm__op" aria-hidden="true">=</span>` +
    `<figure><figcaption>${esc(an + bn)}</figcaption>${table(c, 'c', an + bn)}</figure>` +
    `</div>`
  )
}
