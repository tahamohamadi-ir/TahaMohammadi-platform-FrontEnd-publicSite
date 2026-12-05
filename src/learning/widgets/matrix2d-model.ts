/**
 * 2×2 linear map on the plane (Learning v2 P3-05). Pure SVG renderer shared by
 * the build-time fallback (t = 1) and `<lx-matrix2d>`.
 */
export type M2 = [[number, number], [number, number]]

export interface Matrix2dConfig {
  id: string
  matrix: M2
  editable: boolean
  show: string[]
  presets: { label: string; matrix: M2 }[]
  goal: { matrix: M2; tol: number } | null
}

export const RANGE = 4
const SIZE = 320
const S = SIZE / (2 * RANGE)

const isM2 = (v: unknown): v is M2 =>
  Array.isArray(v) &&
  v.length === 2 &&
  v.every(
    (r) =>
      Array.isArray(r) &&
      r.length === 2 &&
      r.every((n) => typeof n === 'number' && Number.isFinite(n)),
  )

export function normalizeMatrix2d(
  raw: Record<string, unknown>,
): Matrix2dConfig {
  const goal =
    raw.goal && typeof raw.goal === 'object'
      ? (raw.goal as Record<string, unknown>)
      : null
  return {
    id: String(raw.id ?? ''),
    matrix: isM2(raw.matrix)
      ? raw.matrix
      : [
          [1, 0],
          [0, 1],
        ],
    editable: raw.editable !== false,
    show: Array.isArray(raw.show)
      ? raw.show.map(String)
      : ['grid', 'unit-square', 'basis', 'det'],
    presets: Array.isArray(raw.presets)
      ? (raw.presets as Record<string, unknown>[])
          .filter((p) => p && isM2(p.matrix))
          .map((p) => ({
            label: String(p.label ?? ''),
            matrix: p.matrix as M2,
          }))
      : [],
    goal:
      goal && isM2(goal.matrix)
        ? {
            matrix: goal.matrix,
            tol: typeof goal.tol === 'number' ? goal.tol : 0.01,
          }
        : null,
  }
}

export const det2 = (m: M2) => m[0][0] * m[1][1] - m[0][1] * m[1][0]

/** Linear interpolation from the identity to `m`. */
export function lerpM(m: M2, t: number): M2 {
  return [
    [1 + (m[0][0] - 1) * t, m[0][1] * t],
    [m[1][0] * t, 1 + (m[1][1] - 1) * t],
  ]
}

export function reachesGoal(cfg: Matrix2dConfig, m: M2): boolean {
  if (!cfg.goal) return false
  const g = cfg.goal
  return m.every((r, i) =>
    r.every((v, j) => Math.abs(v - g.matrix[i][j]) <= g.tol),
  )
}

export const fmt = (n: number) => {
  const r = Math.round(n * 100) / 100
  return Object.is(r, -0) ? '0' : String(r)
}

const px = (x: number) => Math.round((SIZE / 2 + x * S) * 10) / 10
const py = (y: number) => Math.round((SIZE / 2 - y * S) * 10) / 10

function apply(m: M2, x: number, y: number): [number, number] {
  return [m[0][0] * x + m[0][1] * y, m[1][0] * x + m[1][1] * y]
}

function arrow(cls: string, to: [number, number], label: string): string {
  const [tx, ty] = [px(to[0]), py(to[1])]
  const [fx, fy] = [px(0), py(0)]
  const len = Math.hypot(tx - fx, ty - fy)
  if (len < 1) return ''
  const ux = (tx - fx) / len,
    uy = (ty - fy) / len
  const hs = Math.min(10, len * 0.4)
  const bx = tx - ux * hs,
    by = ty - uy * hs
  const r = (n: number) => Math.round(n * 10) / 10
  return (
    `<g class="${cls}"><line x1="${fx}" y1="${fy}" x2="${r(bx)}" y2="${r(by)}"/>` +
    `<polygon points="${tx},${ty} ${r(bx - uy * hs * 0.45)},${r(by + ux * hs * 0.45)} ${r(bx + uy * hs * 0.45)},${r(by - ux * hs * 0.45)}"/>` +
    `<text x="${r(tx + ux * 10 + 4)}" y="${r(ty + uy * 10 + 4)}">${label}</text></g>`
  )
}

export function renderMatrix2dSvg(
  cfg: Matrix2dConfig,
  m: M2,
  alt: string,
): string {
  const show = new Set(cfg.show)
  const parts: string[] = []
  const lines: string[] = []
  for (let k = -RANGE; k <= RANGE; k++)
    lines.push(`M${px(k)} 0V${SIZE}M0 ${py(k)}H${SIZE}`)
  parts.push(`<path class="lx-m2__bg" d="${lines.join('')}"/>`)
  parts.push(
    `<path class="lx-m2__axis" d="M0 ${py(0)}H${SIZE}M${px(0)} 0V${SIZE}"/>`,
  )
  if (show.has('grid')) {
    const g: string[] = []
    const far = RANGE * 3
    for (let k = -far; k <= far; k++) {
      const a = apply(m, k, -far),
        b = apply(m, k, far)
      const c = apply(m, -far, k),
        d = apply(m, far, k)
      g.push(`M${px(a[0])} ${py(a[1])}L${px(b[0])} ${py(b[1])}`)
      g.push(`M${px(c[0])} ${py(c[1])}L${px(d[0])} ${py(d[1])}`)
    }
    parts.push(`<path class="lx-m2__grid" d="${g.join('')}"/>`)
  }
  if (show.has('unit-square')) {
    const pts = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([x, y]) => apply(m, x, y))
    parts.push(
      `<polygon class="lx-m2__sq${det2(m) < 0 ? ' is-flipped' : ''}" points="${pts
        .map((p) => `${px(p[0])},${py(p[1])}`)
        .join(' ')}"/>`,
    )
  }
  if (show.has('basis')) {
    parts.push(arrow('lx-m2__i lx-c-1 lx-sym-i', apply(m, 1, 0), 'î'))
    parts.push(arrow('lx-m2__j lx-c-2 lx-sym-j', apply(m, 0, 1), 'ĵ'))
  }
  return `<svg class="lx-m2__svg" viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="${alt.replace(/"/g, '&quot;')}">${parts.join('')}</svg>`
}

/** Readout: the matrix as a bracketed grid and its determinant. */
export function readoutHtml(m: M2, showDet: boolean): string {
  return (
    `<span class="lx-m2__mat" dir="ltr"><span>${fmt(m[0][0])}</span><span>${fmt(m[0][1])}</span><span>${fmt(m[1][0])}</span><span>${fmt(m[1][1])}</span></span>` +
    (showDet
      ? `<span class="lx-m2__det" dir="ltr">det = ${fmt(det2(m))}</span>`
      : '')
  )
}

export { SIZE, S }
