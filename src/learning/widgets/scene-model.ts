/**
 * `scene` widget model (Learning v2 P6-08): a small illustrated SVG drawn from
 * shapes whose numbers are expressions of slider values and of a looping time
 * `t` (0 to 1). One engine draws many different pictures: a person who moves
 * away, a wave that travels to an ear, a phasor that spins out a sine.
 * Pure; used at build time for the no-JS picture and in the browser per frame.
 */
import { evalExpr, exprVars, parseExpr, roundTo, type Expr } from '../expr'
import { toParam, type Param } from './plot-model'

export interface SceneTime {
  /** Seconds for one loop of `t`. */
  period: number
  /** Value of `t` for the still picture (no JS, reduced motion). */
  still: number
}

export interface SceneConfig {
  id: string
  w: number
  h: number
  params: Record<string, Param>
  /** Slider labels (translatable). */
  labels: Record<string, string>
  /** Named values worked out in order from params and `t`, for the items. */
  calc: [string, string][]
  items: unknown[]
  time: SceneTime | null
  alt: string
}

const COLOURS = new Set([
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  'ink',
  'muted',
  'soft',
  'line',
  'white',
  'skin',
  'none',
])
const KINDS = [
  'rect',
  'circle',
  'ellipse',
  'line',
  'poly',
  'curve',
  'text',
  'g',
] as const
type Kind = (typeof KINDS)[number]

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const r2 = (n: number) => Math.round(n * 100) / 100
const MAX_ITEMS = 160

const src = (v: unknown) =>
  typeof v === 'number' ? String(v) : typeof v === 'string' ? v : ''

const cache = new Map<string, Expr>()
const parse = (s: string): Expr => {
  let e = cache.get(s)
  if (!e) {
    e = parseExpr(s)
    cache.set(s, e)
  }
  return e
}

/** Walk every expression a scene contains (for validation and variables). */
function eachExpr(
  items: unknown[],
  visit: (s: string, what: string, extra: string[]) => void,
  path = 'items',
  depth = 0,
): void {
  items.forEach((it, i) => {
    const o = (it ?? {}) as Record<string, unknown>
    const at = `${path}[${i}]`
    const kind = KINDS.find((k) => k in o)
    if (!kind) return
    const num = (v: unknown, what: string, extra: string[] = []) => {
      const s = src(v)
      if (s) visit(s, `${at}.${what}`, extra)
    }
    for (const k of ['o', 'scale', 'rot', 'w', 'hue', 'sat', 'lum'])
      if (o[k] !== undefined) num(o[k], k)
    if (Array.isArray(o.at)) o.at.forEach((v, j) => num(v, `at[${j}]`))
    const v = o[kind]
    if (kind === 'g') {
      if (depth < 3 && Array.isArray(v))
        eachExpr(v, visit, `${at}.g`, depth + 1)
    } else if (kind === 'poly') {
      for (const [j, p] of (Array.isArray(v) ? v : []).entries())
        if (Array.isArray(p)) p.forEach((c, k) => num(c, `poly[${j}][${k}]`))
    } else if (kind === 'curve') {
      const c = (v ?? {}) as Record<string, unknown>
      num(c.x, 'curve.x', ['u'])
      num(c.y, 'curve.y', ['u'])
      if (Array.isArray(c.u)) c.u.forEach((x, j) => num(x, `curve.u[${j}]`))
    } else if (kind === 'text') {
      const a = Array.isArray(v) ? v : []
      num(a[0], 'text[0]')
      num(a[1], 'text[1]')
      for (const m of String(a[2] ?? '').matchAll(/\{([^}|]+)(?:\|\d)?\}/g))
        visit(m[1], `${at}.text`, [])
    } else if (Array.isArray(v)) v.forEach((x, j) => num(x, `${kind}[${j}]`))
  })
}

/**
 * Validate a raw config. `known` are page variables defined earlier; returns
 * the config and a list of problems (the config is unusable if any).
 */
export function normalizeScene(
  raw: Record<string, unknown>,
  known: Map<string, number>,
): { cfg: SceneConfig; errors: string[] } {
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
  const labels: Record<string, string> = {}
  if (raw.labels && typeof raw.labels === 'object')
    for (const [k, v] of Object.entries(raw.labels as Record<string, unknown>))
      labels[k] = String(v)
  const calc: [string, string][] = []
  const names = new Set([...known.keys(), ...Object.keys(params), 't'])
  if (raw.calc && typeof raw.calc === 'object')
    for (const [k, v] of Object.entries(raw.calc as Record<string, unknown>)) {
      const e = src(v)
      try {
        for (const x of exprVars(parse(e)))
          if (!names.has(x))
            errors.push(`calc '${k}' uses unknown variable '${x}'`)
      } catch (err) {
        errors.push(`calc '${k}': ${(err as Error).message}`)
      }
      if (names.has(k)) errors.push(`calc '${k}' repeats a name`)
      names.add(k)
      calc.push([k, e])
    }
  const items = Array.isArray(raw.items) ? raw.items : []
  if (!items.length) errors.push('scene needs items')
  let count = 0
  const count1 = (list: unknown[], d = 0) => {
    for (const it of list) {
      count++
      const o = (it ?? {}) as Record<string, unknown>
      if (!KINDS.some((k) => k in o))
        errors.push(`an item needs one of: ${KINDS.join(', ')}`)
      for (const k of ['c', 'fill', 'stroke'])
        if (o[k] !== undefined && !COLOURS.has(String(o[k])))
          errors.push(
            `colour '${String(o[k])}' is not one of ${[...COLOURS].join(' ')}`,
          )
      if (Array.isArray(o.g)) {
        if (d >= 3) errors.push('groups nest at most three deep')
        else count1(o.g, d + 1)
      }
    }
  }
  count1(items)
  if (count > MAX_ITEMS) errors.push(`a scene has at most ${MAX_ITEMS} items`)
  eachExpr(items, (s, what, extra) => {
    try {
      for (const v of exprVars(parse(s)))
        if (!names.has(v) && !extra.includes(v))
          errors.push(`${what} uses unknown variable '${v}'`)
    } catch (err) {
      errors.push(`${what}: ${(err as Error).message}`)
    }
  })
  let time: SceneTime | null = null
  if (raw.time !== undefined && raw.time !== null && raw.time !== false) {
    const t = (raw.time === true ? {} : raw.time) as Record<string, unknown>
    const period = Number(t.period ?? 6)
    const still = Number(t.still ?? 0.35)
    if (!(period >= 1 && period <= 30)) errors.push('time.period is 1 to 30 s')
    if (!(still >= 0 && still <= 1)) errors.push('time.still is 0 to 1')
    time = { period, still }
  }
  const w = Number(raw.w ?? 400)
  const h = Number(raw.h ?? 240)
  if (!(w >= 100 && w <= 1000 && h >= 80 && h <= 800))
    errors.push('w is 100 to 1000 and h is 80 to 800')
  return {
    cfg: {
      id: String(raw.id ?? ''),
      w,
      h,
      params,
      labels,
      calc,
      items,
      time,
      alt: String(raw.alt ?? raw.caption ?? 'illustration').replace(/\$/g, ''),
    },
    errors,
  }
}

/** Build-time values: earlier page vars plus this scene's params and still t. */
export function sceneDefaults(
  cfg: SceneConfig,
  known: Map<string, number> | Record<string, number>,
): Record<string, number> {
  const base = known instanceof Map ? Object.fromEntries(known) : { ...known }
  for (const [k, p] of Object.entries(cfg.params)) base[k] ??= p[3]
  base.t = cfg.time ? cfg.time.still : 0
  return base
}

/** Add the calc values to a variable set. */
export function withCalc(
  cfg: SceneConfig,
  vars: Record<string, number>,
): Record<string, number> {
  const out = { ...vars }
  for (const [k, e] of cfg.calc) out[k] = val(e, out)
  return out
}

/** Variable names the scene reads (to know when to redraw). */
export function sceneVars(cfg: SceneConfig): Set<string> {
  const out = new Set<string>(Object.keys(cfg.params))
  const read = (s: string) => {
    try {
      exprVars(parse(s), out)
    } catch {
      /* validated at build time */
    }
  }
  eachExpr(cfg.items, read)
  cfg.calc.forEach(([, e]) => read(e))
  for (const [k] of cfg.calc) out.delete(k)
  out.delete('t')
  out.delete('u')
  return out
}

const val = (v: unknown, vars: Record<string, number>, fallback = 0) => {
  const s = src(v)
  if (!s) return fallback
  try {
    const n = evalExpr(parse(s), vars)
    return Number.isFinite(n) ? n : fallback
  } catch {
    return fallback
  }
}

const colour = (c: unknown, kind: 'f' | 's') =>
  c === undefined || c === 'none' ? '' : ` lx-sc-${kind}-${String(c)}`

function style(o: Record<string, unknown>, vars: Record<string, number>) {
  const fill = o.fill ?? o.c
  const stroke = o.stroke
  let cls = 'lx-sc-i'
  cls +=
    fill === undefined
      ? o.hue === undefined
        ? ' lx-sc-nofill'
        : ''
      : colour(fill, 'f')
  cls += stroke === undefined ? '' : colour(stroke, 's')
  if (o.dash) cls += ' lx-sc-dash'
  if (o.hue !== undefined) cls += ' lx-sc-hue'
  let attr = ` class="${cls}"`
  if (o.hue !== undefined)
    attr += ` style="fill:hsl(${Math.round(val(o.hue, vars, 0))} ${Math.round(val(o.sat, vars, 70))}% ${Math.round(val(o.lum, vars, 52))}%)"`
  if (o.w !== undefined) attr += ` stroke-width="${r2(val(o.w, vars, 1.5))}"`
  if (o.o !== undefined)
    attr += ` opacity="${r2(Math.max(0, Math.min(1, val(o.o, vars, 1))))}"`
  return attr
}

function draw(
  items: unknown[],
  vars: Record<string, number>,
  depth = 0,
): string {
  let out = ''
  for (const it of items) {
    const o = (it ?? {}) as Record<string, unknown>
    const kind = KINDS.find((k) => k in o) as Kind | undefined
    if (!kind) continue
    const v = o[kind]
    const n = (x: unknown) => r2(val(x, vars))
    const a = Array.isArray(v) ? v : []
    // lines and curves are drawn with `c` as their stroke colour
    const st = style(
      kind === 'line' || kind === 'curve'
        ? { ...o, c: undefined, fill: undefined, stroke: o.stroke ?? o.c }
        : o,
      vars,
    )
    if (kind === 'rect')
      out += `<rect x="${n(a[0])}" y="${n(a[1])}" width="${Math.max(0, n(a[2]))}" height="${Math.max(0, n(a[3]))}"${o.r ? ` rx="${n(o.r)}"` : ''}${st}/>`
    else if (kind === 'circle')
      out += `<circle cx="${n(a[0])}" cy="${n(a[1])}" r="${Math.max(0, n(a[2]))}"${st}/>`
    else if (kind === 'ellipse')
      out += `<ellipse cx="${n(a[0])}" cy="${n(a[1])}" rx="${Math.max(0, n(a[2]))}" ry="${Math.max(0, n(a[3]))}"${st}/>`
    else if (kind === 'line')
      out += `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(a[2])}" y2="${n(a[3])}"${st}/>`
    else if (kind === 'poly') {
      const pts = a
        .filter((p): p is unknown[] => Array.isArray(p))
        .map((p) => `${n(p[0])},${n(p[1])}`)
        .join(' ')
      out += `<${o.close === false ? 'polyline' : 'polygon'} points="${pts}"${st}/>`
    } else if (kind === 'curve') {
      const c = (v ?? {}) as Record<string, unknown>
      const [u0, u1] = Array.isArray(c.u)
        ? [val(c.u[0], vars), val(c.u[1], vars, 1)]
        : [0, 1]
      const steps = Math.max(2, Math.min(240, Number(c.n ?? 80)))
      let d = ''
      for (let i = 0; i <= steps; i++) {
        const u = u0 + ((u1 - u0) * i) / steps
        const sc = { ...vars, u }
        d += `${i ? 'L' : 'M'}${r2(val(c.x, sc))} ${r2(val(c.y, sc))}`
      }
      out += `<path d="${d}"${st}/>`
    } else if (kind === 'text') {
      const label = String(a[2] ?? '').replace(
        /\{([^}|]+)(?:\|(\d))?\}/g,
        (_, e: string, dg?: string) =>
          String(roundTo(val(e, vars), dg === undefined ? 1 : Number(dg))),
      )
      const size = o.size ? Number(o.size) : 12
      out += `<text x="${n(a[0])}" y="${n(a[1])}" font-size="${size}" text-anchor="${o.anchor ?? 'middle'}" class="lx-sc-text${colour(o.fill ?? o.c, 'f')}${o.bold ? ' is-bold' : ''}"${o.o !== undefined ? ` opacity="${r2(Math.max(0, Math.min(1, val(o.o, vars, 1))))}"` : ''}>${esc(label)}</text>`
    } else if (kind === 'g' && depth < 3) {
      const at = Array.isArray(o.at) ? o.at : [0, 0]
      const sc = o.scale === undefined ? 1 : val(o.scale, vars, 1)
      const rot = o.rot === undefined ? 0 : val(o.rot, vars, 0)
      out +=
        `<g transform="translate(${n(at[0])} ${n(at[1])})${rot ? ` rotate(${r2(rot)})` : ''}${sc !== 1 ? ` scale(${r2(sc)})` : ''}"` +
        `${o.o !== undefined ? ` opacity="${r2(Math.max(0, Math.min(1, val(o.o, vars, 1))))}"` : ''}>` +
        draw(a, vars, depth + 1) +
        `</g>`
    }
  }
  return out
}

/** The picture at the given variable values. */
export function renderSceneSvg(
  cfg: SceneConfig,
  vars: Record<string, number>,
): string {
  return (
    `<svg class="lx-sc__svg" viewBox="0 0 ${cfg.w} ${cfg.h}" role="img" aria-label="${esc(cfg.alt)}">` +
    draw(cfg.items, withCalc(cfg, vars)) +
    `</svg>`
  )
}
