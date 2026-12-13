type Pair = [number, number]
type Range = [number, number, number, number]
type Inverse = {
  kind: 'tsvd'
  sigma: Pair
  truth: Pair
  noise: number
  cutoff: number
}
export type Spectral = { range: Range } & (
  { kind: 'pca'; points: Pair[] } | { kind: 'svd'; matrix: Pair[] } | Inverse
)
const numeric = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100
const pair = (v: unknown): v is Pair =>
  Array.isArray(v) && v.length === 2 && v.every(numeric)
const rows = (v: unknown): v is Pair[] =>
  Array.isArray(v) && v.length >= 2 && v.length <= 24 && v.every(pair)
export function spectralConfig(raw: unknown): Spectral | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>,
    r = v.range
  if (!Array.isArray(r) || r.length !== 4 || !r.every(numeric)) return null
  const [lo, hi, step, start] = r
  const fits = (x: number) =>
    x >= lo &&
    x <= hi &&
    Math.abs((x - lo) / step - Math.round((x - lo) / step)) < 1e-8
  if (!(
    lo < hi &&
    step >= 0.001 &&
    (hi - lo) / step <= 10000 &&
    fits(hi) &&
    fits(start)
  ))
    return null
  if (Object.keys(v).length !== (v.kind === 'tsvd' ? 6 : 3)) return null
  switch (v.kind) {
    case 'pca': {
      if (!rows(v.points) || lo < -90 || hi > 90) return null
      const first = v.points[0]
      if (
        !v.points.some(([x, y]) => x !== first[0] || y !== first[1]) ||
        project(v.points, start).centered.every(
          ([x, y]) => Math.hypot(x, y) < 1e-10,
        )
      )
        return null
      break
    }
    case 'svd':
      if (
        !rows(v.matrix) ||
        !v.matrix.some(([x, y]) => x !== 0 || y !== 0) ||
        lo !== 0 ||
        hi !== 2 ||
        step !== 1
      )
        return null
      break
    case 'tsvd':
      if (
        !pair(v.sigma) ||
        v.sigma[0] < v.sigma[1] ||
        v.sigma[1] < 0.000001 ||
        !pair(v.truth) ||
        !numeric(v.noise) ||
        !numeric(v.cutoff) ||
        lo < 0 ||
        !fits(v.cutoff)
      )
        return null
      break
    default:
      return null
  }
  return raw as Spectral
}
// The principal right singular vector is the leading eigenvector of the 2×2 Gram matrix.
function axis(data: Pair[]) {
  let xx = 0,
    xy = 0,
    yy = 0
  for (const [x, y] of data) {
    xx += x * x
    xy += x * y
    yy += y * y
  }
  return { theta: 0.5 * Math.atan2(2 * xy, xx - yy), energy: xx + yy }
}
function along(rows: Pair[], theta: number): Pair[] {
  const a = Math.cos(theta),
    b = Math.sin(theta)
  return rows.map(([x, y]) => {
    const t = x * a + y * b
    return [a * t, b * t]
  })
}
export function project(points: Pair[], degrees: number) {
  const mean = (i: number) =>
    points.reduce((s, p) => s + p[i], 0) / points.length
  const a = mean(0),
    b = mean(1)
  const centered: Pair[] = points.map(([x, y]) => [x - a, y - b])
  const { theta, energy } = axis(centered)
  const projected = along(centered, (degrees * Math.PI) / 180)
  return {
    centered,
    projected,
    angle: (theta * 180) / Math.PI,
    fraction: axis(projected).energy / energy,
  }
}
export function truncate(data: Pair[], rank: number) {
  const { theta } = axis(data)
  const top = along(data, theta)
  const residual = (m: Pair[]) =>
    Math.hypot(...data.flatMap(([x, y], i) => [x - m[i][0], y - m[i][1]]))
  const matrix: Pair[] =
    rank === 2 ? data : rank === 1 ? top : data.map(() => [0, 0])
  return {
    matrix,
    error: residual(matrix),
    sigma: [Math.hypot(...top.flat()), residual(top)],
  }
}
export function solve(c: Inverse, tau: number) {
  const [a, b] = c.sigma,
    [u, v] = c.truth
  const rhs = b * v + c.noise
  const x = a > tau ? u : 0,
    y = b > tau ? rhs / b : 0
  return {
    x,
    y,
    rank: Number(a > tau) + Number(b > tau),
    error: Math.hypot(x - u, y - v),
    residual: Math.hypot(a * (x - u), b * y - rhs),
  }
}
