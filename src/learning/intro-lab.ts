type Pair = [number, number]
type Range = [number, number, number, number]
export type IntroLab = { range: Range } & (
  | { kind: 'dot'; u: Pair; vx: number }
  | { kind: 'softmax'; base: number; shift: number }
  | { kind: 'attention'; keys: Pair; values: Pair }
)
const defaults: Record<IntroLab['kind'], IntroLab> = {
  dot: { kind: 'dot', range: [-3, 3, 0.25, 0], u: [1, 2], vx: 2 },
  softmax: { kind: 'softmax', range: [-8, 8, 0.25, 2], base: 0, shift: 1000 },
  attention: {
    kind: 'attention',
    range: [-3, 3, 0.01, 1.0986122886681098],
    keys: [1, 0],
    values: [4, 0],
  },
}
const scalar = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 100
const pair = (v: unknown): v is Pair =>
  Array.isArray(v) && v.length === 2 && v.every(scalar)
export function introLab(raw: unknown): IntroLab | null {
  if (raw === 'dot' || raw === 'softmax' || raw === 'attention')
    return defaults[raw]
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    Object.keys(raw).length !== 4
  )
    return null
  const v = raw as Record<string, unknown>,
    r = v.range
  if (!Array.isArray(r) || r.length !== 4 || !r.every(scalar)) return null
  const [lo, hi, step, start] = r
  const fits = (x: number) => x >= lo && x <= hi
  const aligned = (x: number) =>
    fits(x) && Math.abs((x - lo) / step - Math.round((x - lo) / step)) < 1e-8
  if (!(
    lo < hi &&
    step >= 0.001 &&
    (hi - lo) / step <= 10000 &&
    aligned(hi) &&
    fits(start)
  ))
    return null
  switch (v.kind) {
    case 'dot':
      if (
        !pair(v.u) ||
        !scalar(v.vx) ||
        !v.u.some(Boolean) ||
        !aligned(start) ||
        !aligned(-v.u[0]) ||
        !aligned(-v.u[1])
      )
        return null
      break
    case 'softmax':
      if (
        !scalar(v.base) ||
        typeof v.shift !== 'number' ||
        !(v.shift > 0 && v.shift <= 10000) ||
        !aligned(start) ||
        !aligned(0)
      )
        return null
      break
    case 'attention':
      // Exact reset queries such as ln(3) need not lie on the slider grid.
      if (!pair(v.keys) || !pair(v.values) || !fits(-start) || !aligned(0))
        return null
      break
    default:
      return null
  }
  return raw as IntroLab
}
export function binaryWeights(a: number, b: number): Pair {
  const m = Math.max(a, b),
    u = Math.exp(a - m),
    v = Math.exp(b - m)
  return [u / (u + v), v / (u + v)]
}
export function attend(
  config: Extract<IntroLab, { kind: 'attention' }>,
  query: number,
  swapped: boolean,
) {
  const [a, b] = config.keys.map((k) => k * query)
  const [p, q] = binaryWeights(a, b)
  const [v, w] = config.values
  return {
    a,
    b,
    p,
    q,
    first: swapped ? w : v,
    second: swapped ? v : w,
    result: swapped ? p * w + q * v : p * v + q * w,
  }
}
