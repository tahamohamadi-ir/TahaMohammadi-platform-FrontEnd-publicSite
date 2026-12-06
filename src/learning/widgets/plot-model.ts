/**
 * `plot` widget model (Learning v2 P6-04): functions of x with parameters,
 * points, a shaded area and a point the reader drags along a curve. Pure;
 * used at build time for the no-JS SVG and in the browser on every change.
 */
import { evalExpr, exprVars, parseExpr, roundTo, type Expr } from '../expr'

/** A page variable a widget owns: [min, max, step, default]. */
export type Param = [number, number, number, number]

export interface PlotFn {
  f: string
  label: string
}

export interface PlotPoint {
  x: string
  y: string
  label: string
}

export interface PlotConfig {
  id: string
  fns: PlotFn[]
  params: Record<string, Param>
  x: [number, number]
  y: [number, number]
  points: PlotPoint[]
  shade: { fn: number; from: string; to: string } | null
  trace: { fn: number; var: string } | null
  alt: string
}

export const W = 480
export const H = 300
const PAD = 26
const SAMPLES = 240

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const r1 = (n: number) => Math.round(n * 10) / 10

function range(v: unknown, fallback: [number, number]): [number, number] {
  if (
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    v[0] < v[1]
  )
    return [v[0], v[1]]
  return fallback
}

/** `[min, max, step, default]`; default falls back to min. */
export function toParam(v: unknown): Param | null {
  if (!Array.isArray(v) || v.length < 3) return null
  const [min, max, step, def = v[0]] = v.map(Number)
  if (![min, max, step, def].every(Number.isFinite)) return null
  if (min >= max || step <= 0 || def < min || def > max) return null
  return [min, max, step, def]
}

const exprSrc = (v: unknown) =>
  typeof v === 'number' ? String(v) : typeof v === 'string' ? v : ''

/**
 * Validate a raw config. `known` are page variables defined earlier; returns
 * the config and a list of problems (the config is unusable if any).
 */
export function normalizePlot(
  raw: Record<string, unknown>,
  known: Map<string, number>,
): { cfg: PlotConfig; errors: string[] } {
  const errors: string[] = []
  const params: Record<string, Param> = {}
  if (raw.params && typeof raw.params === 'object')
    for (const [k, v] of Object.entries(
      raw.params as Record<string, unknown>,
    )) {
      const p = toParam(v)
      if (!p) errors.push(`param '${k}' must be [min, max, step, default]`)
      else params[k] = p
    }
  const names = new Set([...known.keys(), ...Object.keys(params), 'x'])
  const check = (src: string, what: string, allowX: boolean) => {
    try {
      const e = parseExpr(src)
      for (const v of exprVars(e))
        if (!names.has(v) || (v === 'x' && !allowX))
          errors.push(`${what} uses unknown variable '${v}'`)
    } catch (err) {
      errors.push(`${what}: ${(err as Error).message}`)
    }
  }
  const fns: PlotFn[] = (Array.isArray(raw.fns) ? raw.fns : [])
    .slice(0, 4)
    .map((f) =>
      typeof f === 'string'
        ? { f, label: '' }
        : {
            f: exprSrc((f as Record<string, unknown>)?.f),
            label: String((f as Record<string, unknown>)?.label ?? ''),
          },
    )
  if (!fns.length) errors.push('plot needs fns')
  fns.forEach((f, i) => check(f.f, `fns[${i}]`, true))
  const points: PlotPoint[] = (Array.isArray(raw.points) ? raw.points : [])
    .slice(0, 12)
    .map((p) => {
      if (Array.isArray(p))
        return { x: exprSrc(p[0]), y: exprSrc(p[1]), label: String(p[2] ?? '') }
      const o = (p ?? {}) as Record<string, unknown>
      return { x: exprSrc(o.x), y: exprSrc(o.y), label: String(o.label ?? '') }
    })
  points.forEach((p, i) => {
    check(p.x, `points[${i}].x`, false)
    check(p.y, `points[${i}].y`, false)
  })
  let shade: PlotConfig['shade'] = null
  if (raw.shade && typeof raw.shade === 'object') {
    const s = raw.shade as Record<string, unknown>
    shade = {
      fn: Number(s.fn ?? 0),
      from: exprSrc(s.from ?? 0),
      to: exprSrc(s.to ?? 1),
    }
    if (!fns[shade.fn]) errors.push('shade.fn is not a function index')
    check(shade.from, 'shade.from', false)
    check(shade.to, 'shade.to', false)
  }
  let trace: PlotConfig['trace'] = null
  if (raw.trace && typeof raw.trace === 'object') {
    const t = raw.trace as Record<string, unknown>
    trace = { fn: Number(t.fn ?? 0), var: String(t.var ?? '') }
    if (!fns[trace.fn]) errors.push('trace.fn is not a function index')
    if (!params[trace.var]) errors.push('trace.var must be one of the params')
  }
  const x = range(raw.x, [-5, 5])
  const cfg: PlotConfig = {
    id: String(raw.id ?? ''),
    fns,
    params,
    x,
    y: [0, 0],
    points,
    shade,
    trace,
    alt: String(raw.alt ?? raw.caption ?? 'plot').replace(/\$/g, ''),
  }
  cfg.y = range(
    raw.y,
    errors.length ? [-5, 5] : autoY(cfg, defaults(cfg, known)),
  )
  return { cfg, errors }
}

/** Build-time variable values for one plot: earlier page vars plus its params. */
export function defaults(
  cfg: PlotConfig,
  known: Map<string, number> | Record<string, number>,
): Record<string, number> {
  const base = known instanceof Map ? Object.fromEntries(known) : { ...known }
  for (const [k, p] of Object.entries(cfg.params)) base[k] ??= p[3]
  return base
}

function autoY(
  cfg: PlotConfig,
  vars: Record<string, number>,
): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const f of cfg.fns) {
    const e = parseExpr(f.f)
    for (let i = 0; i <= 60; i++) {
      const x = cfg.x[0] + ((cfg.x[1] - cfg.x[0]) * i) / 60
      const y = evalExpr(e, { ...vars, x })
      if (Number.isFinite(y)) {
        lo = Math.min(lo, y)
        hi = Math.max(hi, y)
      }
    }
  }
  if (!Number.isFinite(lo)) return [-5, 5]
  lo = Math.min(lo, 0)
  hi = Math.max(hi, 0)
  if (hi - lo < 1e-9) hi = lo + 1
  const pad = (hi - lo) * 0.1
  return [roundTo(lo - pad, 2), roundTo(hi + pad, 2)]
}

function niceStep(span: number): number {
  const raw = span / 8
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}

export interface Scale {
  sx: (x: number) => number
  sy: (y: number) => number
  ix: (px: number) => number
}

export function scale(cfg: PlotConfig): Scale {
  const [x0, x1] = cfg.x
  const [y0, y1] = cfg.y
  return {
    sx: (x) => PAD + ((x - x0) / (x1 - x0)) * (W - 2 * PAD),
    sy: (y) => H - PAD - ((y - y0) / (y1 - y0)) * (H - 2 * PAD),
    ix: (px) => x0 + ((px - PAD) / (W - 2 * PAD)) * (x1 - x0),
  }
}

/** Path for one function; breaks at gaps and far outside the view. */
function curve(
  e: Expr,
  cfg: PlotConfig,
  vars: Record<string, number>,
  s: Scale,
): string {
  const [x0, x1] = cfg.x
  const [y0, y1] = cfg.y
  const lim = (y1 - y0) * 4
  let d = ''
  let pen = false
  for (let i = 0; i <= SAMPLES; i++) {
    const x = x0 + ((x1 - x0) * i) / SAMPLES
    const y = evalExpr(e, { ...vars, x })
    if (!Number.isFinite(y) || y < y0 - lim || y > y1 + lim) {
      pen = false
      continue
    }
    d += `${pen ? 'L' : 'M'}${r1(s.sx(x))} ${r1(s.sy(y))}`
    pen = true
  }
  return d
}

const val = (src: string, vars: Record<string, number>) => {
  try {
    return evalExpr(parseExpr(src), vars)
  } catch {
    return NaN
  }
}

export function renderPlotSvg(
  cfg: PlotConfig,
  vars: Record<string, number>,
): string {
  const s = scale(cfg)
  const [x0, x1] = cfg.x
  const [y0, y1] = cfg.y
  const parts: string[] = []
  const gx = niceStep(x1 - x0)
  const gy = niceStep(y1 - y0)
  let grid = ''
  let labels = ''
  for (let x = Math.ceil(x0 / gx) * gx; x <= x1 + 1e-9; x += gx) {
    const px = r1(s.sx(x))
    grid += `M${px} ${PAD}V${H - PAD}`
    if (Math.abs(x) > 1e-9)
      labels += `<text x="${px}" y="${r1(Math.min(H - PAD, Math.max(PAD, s.sy(0))) + 13)}">${roundTo(x, 4)}</text>`
  }
  for (let y = Math.ceil(y0 / gy) * gy; y <= y1 + 1e-9; y += gy) {
    const py = r1(s.sy(y))
    grid += `M${PAD} ${py}H${W - PAD}`
    if (Math.abs(y) > 1e-9)
      labels += `<text x="${r1(Math.min(W - PAD, Math.max(PAD, s.sx(0))) - 4)}" y="${py + 4}" class="is-end" text-anchor="end">${roundTo(y, 4)}</text>`
  }
  parts.push(`<path class="lx-plot__grid" d="${grid}"/>`)
  const axes: string[] = []
  if (y0 <= 0 && y1 >= 0) axes.push(`M${PAD} ${r1(s.sy(0))}H${W - PAD}`)
  if (x0 <= 0 && x1 >= 0) axes.push(`M${r1(s.sx(0))} ${PAD}V${H - PAD}`)
  if (axes.length)
    parts.push(`<path class="lx-plot__axis" d="${axes.join('')}"/>`)
  parts.push(`<g class="lx-plot__ticks">${labels}</g>`)

  const exprs = cfg.fns.map((f) => parseExpr(f.f))
  if (cfg.shade) {
    const a = Math.max(x0, Math.min(x1, val(cfg.shade.from, vars)))
    const b = Math.max(x0, Math.min(x1, val(cfg.shade.to, vars)))
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
      const [lo, hi] = a < b ? [a, b] : [b, a]
      const e = exprs[cfg.shade.fn]
      let d = `M${r1(s.sx(lo))} ${r1(s.sy(0))}`
      for (let i = 0; i <= 80; i++) {
        const x = lo + ((hi - lo) * i) / 80
        const y = Math.max(y0, Math.min(y1, evalExpr(e, { ...vars, x })))
        if (Number.isFinite(y)) d += `L${r1(s.sx(x))} ${r1(s.sy(y))}`
      }
      d += `L${r1(s.sx(hi))} ${r1(s.sy(0))}Z`
      parts.push(
        `<path class="lx-plot__shade lx-c-${cfg.shade.fn + 1}" d="${d}"/>`,
      )
    }
  }
  exprs.forEach((e, i) =>
    parts.push(
      `<path class="lx-plot__fn lx-c-${i + 1}" d="${curve(e, cfg, vars, s)}"><title>${escXml(cfg.fns[i].label || `y = ${cfg.fns[i].f}`)}</title></path>`,
    ),
  )
  const dot = (x: number, y: number, label: string, cls: string) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (x < x0 || x > x1 || y < y0 || y > y1) return
    const px = r1(s.sx(x))
    const py = r1(s.sy(y))
    parts.push(
      `<g class="${cls}"><circle cx="${px}" cy="${py}" r="${cls.includes('trace') ? 7 : 4.5}"/>` +
        (label
          ? `<text x="${px + 8}" y="${py - 8}">${escXml(label)}</text>`
          : '') +
        `</g>`,
    )
  }
  for (const p of cfg.points)
    dot(val(p.x, vars), val(p.y, vars), p.label, 'lx-plot__pt')
  if (cfg.trace) {
    const x = vars[cfg.trace.var]
    const y = evalExpr(exprs[cfg.trace.fn], { ...vars, x })
    dot(
      x,
      y,
      `(${roundTo(x, 2)}, ${roundTo(y, 2)})`,
      `lx-plot__trace lx-c-${cfg.trace.fn + 1}`,
    )
  }
  return (
    `<svg class="lx-plot__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escXml(cfg.alt)}">` +
    parts.join('') +
    `</svg>`
  )
}
