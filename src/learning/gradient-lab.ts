type Base = { range: [number, number, number, number] }
export type LabConfig = Base &
  (
    | {
        kind: 'descent'
        initial: number
        center: number
        curvature: number
        steps: number
      }
    | { kind: 'jacobian'; radius: number }
    | { kind: 'backprop'; matrix: [number, number, number, number]; x2: number }
    | { kind: 'chain'; x: number; y: number; w: number; b: number; v: number }
  )
const finite = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 100
const integral = (n: number) => Math.abs(n - Math.round(n)) < 1e-8
export function parseLab(value: unknown): LabConfig | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { kind, range, ...rest } = value as Record<string, unknown>
  if (!Array.isArray(range) || range.length !== 4 || !range.every(finite))
    return null
  const [min, max, step, start] = range
  if (!(
    min < max &&
    start >= min &&
    start <= max &&
    step >= 0.001 &&
    (max - min) / step <= 10000 &&
    integral((max - min) / step) &&
    integral((start - min) / step)
  ))
    return null
  const fields = (names: string[]) =>
    Object.keys(rest).length === names.length &&
    names.every((k) => finite(rest[k]))
  switch (kind) {
    case 'descent':
      if (
        !fields(['initial', 'center', 'curvature', 'steps']) ||
        !finite(rest.curvature) ||
        rest.curvature <= 0 ||
        min < 0 ||
        max * rest.curvature > 6 ||
        !finite(rest.steps) ||
        !Number.isInteger(rest.steps) ||
        rest.steps < 1 ||
        rest.steps > 12
      )
        return null
      break
    case 'jacobian':
      if (
        !fields(['radius']) ||
        !finite(rest.radius) ||
        rest.radius <= 0 ||
        Math.max(Math.abs(min), Math.abs(max)) > Math.PI
      )
        return null
      break
    case 'backprop':
      if (
        Object.keys(rest).length !== 2 ||
        !finite(rest.x2) ||
        !Array.isArray(rest.matrix) ||
        rest.matrix.length !== 4 ||
        !rest.matrix.every(finite)
      )
        return null
      break
    case 'chain':
      if (!fields(['x', 'y', 'w', 'b', 'v']) || min < 0 || max > 5) return null
      break
    default:
      return null
  }
  return value as LabConfig
}
export function evaluateLab(c: LabConfig, t: number) {
  switch (c.kind) {
    case 'descent': {
      const values = [c.initial]
      for (let i = 0; i < c.steps; i++)
        values.push(values[i] - t * c.curvature * (values[i] - c.center))
      return {
        values,
        result: (c.curvature * (values[c.steps] - c.center) ** 2) / 2,
      }
    }
    case 'jacobian': {
      const x = c.radius * Math.cos(t),
        y = c.radius * Math.sin(t)
      return {
        values: [x, y, c.radius, c.radius * t],
        result: Math.hypot(x - c.radius, y - c.radius * t),
      }
    }
    case 'backprop': {
      const [a, b, d, e] = c.matrix
      const u = a * t + b * c.x2,
        v = d * t + e * c.x2
      return {
        values: [u, v, 2 * u, 2 * v, 2 * (a * u + d * v), 2 * (b * u + e * v)],
        result: u * u + v * v,
      }
    }
    case 'chain': {
      const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
      const a = sigmoid(c.w * c.x + c.b),
        error = c.v * a - c.y
      const db = error * c.v * a * (1 - a),
        dw = db * c.x,
        dv = error * a
      const w = c.w - t * dw,
        b = c.b - t * db,
        v = c.v - t * dv
      return {
        values: [error ** 2 / 2, dw, db, dv, w, b, v],
        result: (v * sigmoid(w * c.x + b) - c.y) ** 2 / 2,
      }
    }
  }
}
