/**
 * `planes3d` widget model (Learning v2 P6-03): up to three planes
 * a·x + b·y + c·z = d inside a cube, drawn as an SVG projection that turns
 * with two angles (no WebGL). Also classifies the system: one point, a line,
 * a plane, or nothing in common. Pure; build and browser share it.
 */
import { evalExpr, exprVars, parseExpr, roundTo } from '../expr'

export type V3 = [number, number, number]

export interface Planes3dConfig {
  id: string
  planes: string[][]
  labels: string[]
  box: number
  yaw: number
  pitch: number
  alt: string
}

export type Solution =
  | { kind: 'one'; p: V3 }
  | { kind: 'line'; p: V3; dir: V3 }
  | { kind: 'plane' }
  | { kind: 'none' }

export const SIZE = 360
const EPS = 1e-9

const escXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const r1 = (n: number) => Math.round(n * 10) / 10

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const add = (a: V3, b: V3, k = 1): V3 => [
  a[0] + k * b[0],
  a[1] + k * b[1],
  a[2] + k * b[2],
]
const len = (a: V3) => Math.hypot(...a)
const scaleV = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

const src = (v: unknown) =>
  typeof v === 'number' ? String(v) : typeof v === 'string' ? v : ''

export function normalizePlanes3d(
  raw: Record<string, unknown>,
  known: Map<string, number>,
): { cfg: Planes3dConfig; errors: string[] } {
  const errors: string[] = []
  const planes = (Array.isArray(raw.planes) ? raw.planes : []).map((p) =>
    Array.isArray(p) ? p.map(src) : [],
  )
  if (!planes.length || planes.length > 3)
    errors.push('planes3d needs 1 to 3 planes [a, b, c, d]')
  planes.forEach((p, i) => {
    if (p.length !== 4) errors.push(`planes[${i}] must be [a, b, c, d]`)
    p.forEach((s, k) => {
      try {
        for (const v of exprVars(parseExpr(s)))
          if (!known.has(v))
            errors.push(`planes[${i}][${k}] uses unknown variable '${v}'`)
      } catch (err) {
        errors.push(`planes[${i}][${k}]: ${(err as Error).message}`)
      }
    })
  })
  const box = typeof raw.box === 'number' && raw.box > 0 ? raw.box : 4
  const labels = Array.isArray(raw.labels) ? raw.labels.map(String) : []
  return {
    cfg: {
      id: String(raw.id ?? ''),
      planes,
      labels,
      box,
      yaw: typeof raw.yaw === 'number' ? raw.yaw : 35,
      pitch: typeof raw.pitch === 'number' ? raw.pitch : 25,
      alt: String(raw.alt ?? raw.caption ?? 'planes').replace(/\$/g, ''),
    },
    errors,
  }
}

/** Numeric planes [n, d] from the config and the current variables. */
export function planesAt(
  cfg: Planes3dConfig,
  vars: Record<string, number>,
): [V3, number][] {
  return cfg.planes.map((p) => {
    const [a, b, c, d] = p.map((s) => evalExpr(parseExpr(s), vars))
    return [[a, b, c], d]
  })
}

/** Rank of a matrix given as rows (Gaussian elimination with a tolerance). */
function rank(rows: number[][]): number {
  const m = rows.map((r) => [...r])
  let r = 0
  const cols = m[0]?.length ?? 0
  for (let c = 0; c < cols && r < m.length; c++) {
    let piv = r
    for (let i = r + 1; i < m.length; i++)
      if (Math.abs(m[i][c]) > Math.abs(m[piv][c])) piv = i
    if (Math.abs(m[piv][c]) < 1e-7) continue
    ;[m[r], m[piv]] = [m[piv], m[r]]
    for (let i = r + 1; i < m.length; i++) {
      const f = m[i][c] / m[r][c]
      for (let k = c; k < cols; k++) m[i][k] -= f * m[r][k]
    }
    r++
  }
  return r
}

/** Solve a 3×3 system by Cramer's rule (callers check the determinant). */
function solve3(n: V3[], d: number[]): V3 {
  const det = dot(n[0], cross(n[1], n[2]))
  const col = (k: number): V3[] =>
    n.map((row, i) => row.map((v, j) => (j === k ? d[i] : v)) as V3)
  return [0, 1, 2].map((k) => {
    const m = col(k)
    return dot(m[0], cross(m[1], m[2])) / det
  }) as V3
}

/** A point on two planes and their common direction, or null if parallel. */
function pairLine(a: [V3, number], b: [V3, number]): { p: V3; dir: V3 } | null {
  const dir = cross(a[0], b[0])
  if (len(dir) < EPS) return null
  const p = solve3([a[0], b[0], dir], [a[1], b[1], 0])
  return { p, dir: scaleV(dir, 1 / len(dir)) }
}

export function classify(planes: [V3, number][]): Solution {
  const A = planes.map(([n]) => [...n])
  const Ab = planes.map(([n, d]) => [...n, d])
  if (planes.some(([n]) => len(n) < EPS)) return { kind: 'none' }
  const rA = rank(A)
  if (rA !== rank(Ab)) return { kind: 'none' }
  if (rA === 3)
    return {
      kind: 'one',
      p: solve3(
        planes.map(([n]) => n),
        planes.map(([, d]) => d),
      ),
    }
  if (rA === 1) return { kind: 'plane' }
  // rank 2: the line where two independent planes meet.
  for (let i = 0; i < planes.length; i++)
    for (let j = i + 1; j < planes.length; j++) {
      const l = pairLine(planes[i], planes[j])
      if (l) return { kind: 'line', ...l }
    }
  return { kind: 'none' }
}

/** Polygon where a plane cuts the cube [-R, R]³, in order around its centre. */
export function clipPlane(n: V3, d: number, R: number): V3[] {
  const corners: V3[] = []
  for (const x of [-R, R])
    for (const y of [-R, R]) for (const z of [-R, R]) corners.push([x, y, z])
  const pts: V3[] = []
  for (let i = 0; i < 8; i++)
    for (let j = i + 1; j < 8; j++) {
      const a = corners[i]
      const b = corners[j]
      const diff = [0, 1, 2].filter((k) => a[k] !== b[k]).length
      if (diff !== 1) continue
      const fa = dot(n, a) - d
      const fb = dot(n, b) - d
      if (fa * fb > 0 || (Math.abs(fa) < EPS && Math.abs(fb) < EPS)) continue
      if (Math.abs(fa - fb) < EPS) continue
      const t = fa / (fa - fb)
      const p = add(a, add(b, a, -1), t)
      if (!pts.some((q) => len(add(p, q, -1)) < 1e-6)) pts.push(p)
    }
  if (pts.length < 3) return []
  const c = scaleV(
    pts.reduce((s, p) => add(s, p), [0, 0, 0] as V3),
    1 / pts.length,
  )
  const u0 = add(pts[0], c, -1)
  const u = scaleV(u0, 1 / (len(u0) || 1))
  const v = cross(scaleV(n, 1 / len(n)), u)
  return pts
    .map((p) => {
      const q = add(p, c, -1)
      return { p, a: Math.atan2(dot(q, v), dot(q, u)) }
    })
    .sort((x, y) => x.a - y.a)
    .map((x) => x.p)
}

/** Segment of the line p + t·dir inside the cube, or null. */
export function clipLine(p: V3, dir: V3, R: number): [V3, V3] | null {
  let lo = -Infinity
  let hi = Infinity
  for (let k = 0; k < 3; k++) {
    if (Math.abs(dir[k]) < EPS) {
      if (Math.abs(p[k]) > R) return null
      continue
    }
    const t1 = (-R - p[k]) / dir[k]
    const t2 = (R - p[k]) / dir[k]
    lo = Math.max(lo, Math.min(t1, t2))
    hi = Math.min(hi, Math.max(t1, t2))
  }
  if (lo > hi) return null
  return [add(p, dir, lo), add(p, dir, hi)]
}

export interface View {
  yaw: number
  pitch: number
}

/** Project world (x, y, z; z up) to screen, with depth (bigger = nearer). */
export function projector(view: View, R: number) {
  const a = (view.yaw * Math.PI) / 180
  const b = (view.pitch * Math.PI) / 180
  const s = (SIZE * 0.34) / R
  return (q: V3): [number, number, number] => {
    const x = q[0] * Math.cos(a) - q[1] * Math.sin(a)
    const y = q[0] * Math.sin(a) + q[1] * Math.cos(a)
    // Camera looks along +y, tilted down by `pitch`; right-handed on screen.
    const sy = q[2] * Math.cos(b) + y * Math.sin(b)
    const far = y * Math.cos(b) - q[2] * Math.sin(b)
    return [SIZE / 2 + x * s, SIZE / 2 - sy * s, -far]
  }
}

export function renderPlanes3dSvg(
  cfg: Planes3dConfig,
  vars: Record<string, number>,
  view: View,
): string {
  const R = cfg.box
  const P = projector(view, R)
  const planes = planesAt(cfg, vars)
  const pt = (q: V3) => {
    const [x, y] = P(q)
    return `${r1(x)} ${r1(y)}`
  }
  const parts: string[] = []
  // Cube edges and axes.
  const cube: string[] = []
  const c = (x: number, y: number, z: number): V3 => [x * R, y * R, z * R]
  for (const [a, b] of [
    [c(-1, -1, -1), c(1, -1, -1)],
    [c(-1, 1, -1), c(1, 1, -1)],
    [c(-1, -1, 1), c(1, -1, 1)],
    [c(-1, 1, 1), c(1, 1, 1)],
    [c(-1, -1, -1), c(-1, 1, -1)],
    [c(1, -1, -1), c(1, 1, -1)],
    [c(-1, -1, 1), c(-1, 1, 1)],
    [c(1, -1, 1), c(1, 1, 1)],
    [c(-1, -1, -1), c(-1, -1, 1)],
    [c(1, -1, -1), c(1, -1, 1)],
    [c(-1, 1, -1), c(-1, 1, 1)],
    [c(1, 1, -1), c(1, 1, 1)],
  ] as [V3, V3][])
    cube.push(`M${pt(a)}L${pt(b)}`)
  parts.push(`<path class="lx-p3__cube" d="${cube.join('')}"/>`)
  const axes: [V3, string][] = [
    [[R * 1.15, 0, 0], 'x'],
    [[0, R * 1.15, 0], 'y'],
    [[0, 0, R * 1.15], 'z'],
  ]
  for (const [end, name] of axes) {
    const [x, y] = P(end)
    parts.push(
      `<path class="lx-p3__axis" d="M${pt([0, 0, 0])}L${r1(x)} ${r1(y)}"/><text class="lx-p3__ax" x="${r1(x)}" y="${r1(y)}" dy="-.3em">${name}</text>`,
    )
  }
  // Planes, far ones first.
  const polys = planes
    .map(([n, d], i) => {
      const poly = clipPlane(n, d, R)
      const depth = poly.length
        ? poly.reduce((s, q) => s + P(q)[2], 0) / poly.length
        : 0
      return { i, poly, depth }
    })
    .filter((x) => x.poly.length)
    .sort((a, b) => a.depth - b.depth)
  for (const { i, poly } of polys) {
    const label = cfg.labels[i] ?? ''
    parts.push(
      `<path class="lx-p3__face lx-c-${i + 1}" d="M${poly.map(pt).join('L')}Z">` +
        (label ? `<title>${escXml(label)}</title>` : '') +
        `</path>`,
    )
  }
  // Pairwise intersection lines, then the common solution on top.
  for (let i = 0; i < planes.length; i++)
    for (let j = i + 1; j < planes.length; j++) {
      const l = pairLine(planes[i], planes[j])
      const seg = l && clipLine(l.p, l.dir, R)
      if (seg)
        parts.push(
          `<path class="lx-p3__pair" d="M${pt(seg[0])}L${pt(seg[1])}"/>`,
        )
    }
  const sol = classify(planes)
  if (sol.kind === 'one' && sol.p.every((v) => Math.abs(v) <= R + 1e-6)) {
    const [x, y] = P(sol.p)
    parts.push(`<circle class="lx-p3__sol" cx="${r1(x)}" cy="${r1(y)}" r="6"/>`)
  } else if (sol.kind === 'line') {
    const seg = clipLine(sol.p, sol.dir, R)
    if (seg)
      parts.push(
        `<path class="lx-p3__solline" d="M${pt(seg[0])}L${pt(seg[1])}"/>`,
      )
  }
  return (
    `<svg class="lx-p3__svg" viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="${escXml(cfg.alt)}">` +
    parts.join('') +
    `</svg>`
  )
}

/** Status line text key and the point, for the reader. */
export function statusOf(sol: Solution): { key: string; p: string } {
  if (sol.kind === 'one')
    return {
      key: 'p3One',
      p: `(${sol.p.map((v) => roundTo(v + 0, 2)).join(', ')})`,
    }
  if (sol.kind === 'line') return { key: 'p3Line', p: '' }
  if (sol.kind === 'plane') return { key: 'p3Plane', p: '' }
  return { key: 'p3None', p: '' }
}
