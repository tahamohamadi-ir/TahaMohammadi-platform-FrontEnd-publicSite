/**
 * Pure model and SVG drawing for the `lines` widget: two linear equations
 * a·x + b·y = c on the plane, their intersection, and the three cases
 * (one solution, none, infinitely many). Used at build time and in the browser.
 */
import { num } from './vectors-model'

export type Eq = [number, number, number]

export interface LinesConfig {
  id: string
  eqs: [Eq, Eq]
  edit: boolean
}

export type LinesCase =
  { kind: 'one'; x: number; y: number } | { kind: 'none' } | { kind: 'many' }

const VIEW = { x0: -4, x1: 6, y0: -3, y1: 7, unit: 40 }
const W = (VIEW.x1 - VIEW.x0) * VIEW.unit
const H = (VIEW.y1 - VIEW.y0) * VIEW.unit
const sx = (x: number) => (x - VIEW.x0) * VIEW.unit
const sy = (y: number) => (VIEW.y1 - y) * VIEW.unit
const EPS = 1e-9

export const A_RANGE: [number, number, number] = [-3, 3, 0.5]
export const C_RANGE: [number, number, number] = [-6, 8, 0.5]

export function normalizeLines(raw: Record<string, unknown>): LinesConfig {
  const eq = (v: unknown, fallback: Eq): Eq =>
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n))
      ? [v[0] as number, v[1] as number, v[2] as number]
      : fallback
  const eqs = Array.isArray(raw.eqs) ? raw.eqs : []
  return {
    id: String(raw.id ?? 'lines'),
    eqs: [eq(eqs[0], [1, 1, 3]), eq(eqs[1], [1, -1, 1])],
    edit: raw.edit !== false,
  }
}

export function solveLines([e1, e2]: [Eq, Eq]): LinesCase {
  const [a1, b1, c1] = e1
  const [a2, b2, c2] = e2
  const d = a1 * b2 - a2 * b1
  if (Math.abs(d) > EPS)
    return {
      kind: 'one',
      x: (c1 * b2 - c2 * b1) / d,
      y: (a1 * c2 - a2 * c1) / d,
    }
  const consistent =
    Math.abs(a1 * c2 - a2 * c1) < EPS && Math.abs(b1 * c2 - b2 * c1) < EPS
  return consistent ? { kind: 'many' } : { kind: 'none' }
}

/** "2x + y = 4", "x − 3y = −1" — the way the equation is written by hand. */
export function eqText([a, b, c]: Eq): string {
  const term = (k: number, v: string, first: boolean) => {
    if (Math.abs(k) < EPS) return ''
    const sign = k < 0 ? (first ? '−' : ' − ') : first ? '' : ' + '
    const mag = Math.abs(k)
    return sign + (Math.abs(mag - 1) < EPS ? '' : num(mag)) + v
  }
  const left = term(a, 'x', true) + term(b, 'y', !term(a, 'x', true)) || '0'
  return `${left} = ${num(c)}`
}

function segment([a, b, c]: Eq): [number, number, number, number] | null {
  if (Math.abs(b) > EPS) {
    const y = (x: number) => (c - a * x) / b
    return [VIEW.x0, y(VIEW.x0), VIEW.x1, y(VIEW.x1)]
  }
  if (Math.abs(a) > EPS) return [c / a, VIEW.y0, c / a, VIEW.y1]
  return null
}

export function renderLinesSvg(cfg: LinesConfig, label: string): string {
  let s = ''
  for (let x = VIEW.x0; x <= VIEW.x1; x++)
    s += `<line class="lx-p-grid" x1="${sx(x)}" y1="0" x2="${sx(x)}" y2="${H}"/>`
  for (let y = VIEW.y0; y <= VIEW.y1; y++)
    s += `<line class="lx-p-grid" x1="0" y1="${sy(y)}" x2="${W}" y2="${sy(y)}"/>`
  s += `<line class="lx-p-axis" x1="0" y1="${sy(0)}" x2="${W}" y2="${sy(0)}"/><line class="lx-p-axis" x1="${sx(0)}" y1="0" x2="${sx(0)}" y2="${H}"/>`
  for (let x = VIEW.x0 + 1; x < VIEW.x1; x++)
    if (x)
      s += `<text class="lx-p-tick" x="${sx(x)}" y="${sy(0) + 14}" text-anchor="middle">${x}</text>`
  for (let y = VIEW.y0 + 1; y < VIEW.y1; y++)
    if (y)
      s += `<text class="lx-p-tick" x="${sx(0) - 6}" y="${sy(y) + 3.5}" text-anchor="end">${y}</text>`
  const result = solveLines(cfg.eqs)
  cfg.eqs.forEach((eq, i) => {
    const seg = segment(eq)
    if (!seg) return
    const cls =
      i === 0
        ? 'lx-l-one'
        : `lx-l-two${result.kind === 'many' ? ' lx-l-same' : ''}`
    s += `<line class="${cls}" x1="${sx(seg[0]).toFixed(1)}" y1="${sy(seg[1]).toFixed(1)}" x2="${sx(seg[2]).toFixed(1)}" y2="${sy(seg[3]).toFixed(1)}"/>`
  })
  if (
    result.kind === 'one' &&
    result.x > VIEW.x0 &&
    result.x < VIEW.x1 &&
    result.y > VIEW.y0 &&
    result.y < VIEW.y1
  ) {
    s += `<circle class="lx-p-handle" cx="${sx(result.x).toFixed(1)}" cy="${sy(result.y).toFixed(1)}" r="6.5"/>`
    s += `<text class="lx-p-lbl lx-p-lbl--acc" x="${(sx(result.x) + 11).toFixed(1)}" y="${(sy(result.y) - 9).toFixed(1)}">(${num(result.x)}, ${num(result.y)})</text>`
  }
  const esc = label
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
  return `<svg viewBox="-2 -2 ${W + 4} ${H + 4}" role="img" aria-label="${esc}">${s}</svg>`
}
