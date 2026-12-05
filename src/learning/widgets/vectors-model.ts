/**
 * Pure model and SVG drawing for the `vectors` widget (Learning plan §5).
 * Used at build time for the static fallback and in the browser for every frame.
 */

export interface VectorsConfig {
  id: string
  u: [number, number]
  v: [number, number]
  c?: [number, number]
  target?: [number, number] | null
  lattice?: boolean
  range?: [number, number]
}

export const VIEW = { x0: -4, x1: 6, y0: -3, y1: 7, unit: 40 }
export const C_MIN = -3
export const C_MAX = 3
export const C_STEP = 0.5

const W = (VIEW.x1 - VIEW.x0) * VIEW.unit
const H = (VIEW.y1 - VIEW.y0) * VIEW.unit
const sx = (x: number) => (x - VIEW.x0) * VIEW.unit
const sy = (y: number) => (VIEW.y1 - y) * VIEW.unit
const EPS = 1e-9

export function normalizeConfig(raw: Record<string, unknown>): VectorsConfig {
  const pair = (v: unknown, fallback: [number, number]): [number, number] =>
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n))
      ? [v[0] as number, v[1] as number]
      : fallback
  return {
    id: String(raw.id ?? 'vectors'),
    u: pair(raw.u, [1, 0]),
    v: pair(raw.v, [0, 1]),
    c: pair(raw.c, [1, 1]),
    target: Array.isArray(raw.target) ? pair(raw.target, [0, 0]) : null,
    lattice: raw.lattice === true,
  }
}

export function det(cfg: VectorsConfig): number {
  return cfg.u[0] * cfg.v[1] - cfg.u[1] * cfg.v[0]
}

export function combine(
  cfg: VectorsConfig,
  c: [number, number],
): [number, number] {
  return [c[0] * cfg.u[0] + c[1] * cfg.v[0], c[0] * cfg.u[1] + c[1] * cfg.v[1]]
}

/** Coefficients that land on (x, y), snapped to the slider step; null when parallel. */
export function solve(
  cfg: VectorsConfig,
  x: number,
  y: number,
): [number, number] | null {
  const d = det(cfg)
  if (Math.abs(d) < EPS) return null
  const snap = (n: number) =>
    Math.max(C_MIN, Math.min(C_MAX, Math.round(n / C_STEP) * C_STEP))
  return [
    snap((x * cfg.v[1] - y * cfg.v[0]) / d),
    snap((cfg.u[0] * y - cfg.u[1] * x) / d),
  ]
}

export function reaches(cfg: VectorsConfig, c: [number, number]): boolean {
  if (!cfg.target) return false
  const [x, y] = combine(cfg, c)
  return Math.abs(x - cfg.target[0]) < EPS && Math.abs(y - cfg.target[1]) < EPS
}

/** Whether the target lies on the line both vectors span (only meaningful when parallel). */
export function targetOnSpan(cfg: VectorsConfig): boolean {
  if (!cfg.target) return true
  if (Math.abs(det(cfg)) > EPS) return true
  const [dx, dy] = Math.hypot(...cfg.u) > EPS ? cfg.u : cfg.v
  return Math.abs(dx * cfg.target[1] - dy * cfg.target[0]) < EPS
}

export function num(n: number): string {
  const r = Math.round(n * 100) / 100
  return (r < 0 ? '−' : '') + String(Math.abs(r))
}

/** "2u + v", "u − 0.5v": the combination written the way a student writes it. */
export function formula(c: [number, number]): string {
  const term = (k: number, name: string, first: boolean) => {
    if (Math.abs(k) < EPS) return ''
    const sign = k < 0 ? (first ? '−' : ' − ') : first ? '' : ' + '
    const mag = Math.abs(k)
    return sign + (Math.abs(mag - 1) < EPS ? '' : num(mag)) + name
  }
  const a = term(c[0], 'u', true)
  const b = term(c[1], 'v', !a)
  return a + b || '0'
}

function arrow(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cls: string,
): string {
  const ax = sx(x0),
    ay = sy(y0),
    bx = sx(x1),
    by = sy(y1)
  const dx = bx - ax,
    dy = by - ay,
    len = Math.hypot(dx, dy)
  if (len < 1) return ''
  const ux = dx / len,
    uy = dy / len
  const hl = Math.min(11, len * 0.6),
    hw = hl * 0.55
  const tx = bx - ux * hl,
    ty = by - uy * hl
  const head = cls.split(' ')[0]
  return (
    `<line class="${cls}" x1="${ax}" y1="${ay}" x2="${tx}" y2="${ty}"/>` +
    `<polygon class="${head}-head" points="${bx},${by} ${tx - uy * hw},${ty + ux * hw} ${tx + uy * hw},${ty - ux * hw}"/>`
  )
}

export function renderVectorsSvg(
  cfg: VectorsConfig,
  c: [number, number],
  label: string,
): string {
  const { u, v } = cfg
  const [rx, ry] = combine(cfg, c)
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
  if (Math.abs(det(cfg)) < EPS) {
    const d = Math.hypot(...u) > EPS ? u : v
    s += `<line class="lx-p-span" x1="${sx(-10 * d[0])}" y1="${sy(-10 * d[1])}" x2="${sx(10 * d[0])}" y2="${sy(10 * d[1])}"/>`
  }
  if (cfg.lattice) {
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        const px = i * u[0] + j * v[0],
          py = i * u[1] + j * v[1]
        if (px > VIEW.x0 && px < VIEW.x1 && py > VIEW.y0 && py < VIEW.y1)
          s += `<circle class="lx-p-lat" cx="${sx(px)}" cy="${sy(py)}" r="2.6"/>`
      }
  }
  if (cfg.target) {
    const [tx, ty] = cfg.target
    s += `<g class="${reaches(cfg, c) ? 'is-hit' : ''}"><circle class="lx-p-target" cx="${sx(tx)}" cy="${sy(ty)}" r="9"/><circle class="lx-p-target-dot" cx="${sx(tx)}" cy="${sy(ty)}" r="3"/></g>`
    s += `<text class="lx-p-lbl lx-p-lbl--flag" x="${sx(tx) + 13}" y="${sy(ty) - 9}">w (${num(tx)}, ${num(ty)})</text>`
  }
  s +=
    arrow(0, 0, u[0], u[1], 'lx-p-base') +
    arrow(0, 0, v[0], v[1], 'lx-p-base lx-p-dash')
  s += `<text class="lx-p-lbl" x="${sx(u[0]) + 8}" y="${sy(u[1]) + 16}">u</text><text class="lx-p-lbl" x="${sx(v[0]) - 16}" y="${sy(v[1]) - 6}">v</text>`
  const mx = c[0] * u[0],
    my = c[0] * u[1]
  s +=
    arrow(0, 0, mx, my, 'lx-p-part') +
    arrow(mx, my, rx, ry, 'lx-p-part') +
    arrow(0, 0, rx, ry, 'lx-p-sum')
  s += `<circle class="lx-p-handle" cx="${sx(rx)}" cy="${sy(ry)}" r="6.5"/>`
  const esc = label
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
  return `<svg viewBox="-2 -2 ${W + 4} ${H + 4}" role="img" aria-label="${esc}">${s}</svg>`
}

export function readoutHtml(cfg: VectorsConfig, c: [number, number]): string {
  const [x, y] = combine(cfg, c)
  return `<b>${num(c[0])}</b>·u + <b>${num(c[1])}</b>·v <span class="lx-eq">=</span> (${num(x)}, ${num(y)})`
}

/** Screen coordinates (in viewBox units) → plane coordinates. */
export function toPlane(vbX: number, vbY: number): [number, number] {
  return [VIEW.x0 + vbX / VIEW.unit, VIEW.y1 - vbY / VIEW.unit]
}
