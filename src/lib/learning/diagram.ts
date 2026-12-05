/**
 * `diagram` fence → static SVG at build time (Learning v2 P3-09). No script.
 *
 * ```diagram
 * view: [-1, 5, -1, 4]            # xmin xmax ymin ymax
 * items:
 *   - {grid: 1}
 *   - {vector: [3, 1], sym: u, label: "u"}
 *   - {polygon: [[0,0],[3,1],[4,3],[1,2]], fill: 3, opacity: 0.15}
 * alt: "…"
 * ```
 *
 * Colours come from `sym` (a symbol name, see `SYM_COLOR`) or `fill`/`color`
 * (1–4) and use the same `--lx-c-n` tokens as coloured formulas (P3-06).
 */

export type Pt = [number, number]
export type DiagramItem = Record<string, unknown>
export interface DiagramSpec {
  view: [number, number, number, number]
  items: DiagramItem[]
  alt: string
}

/** Default colour slot for common symbol names (1–4). */
export const SYM_COLOR: Record<string, number> = {
  u: 1,
  i: 1,
  x: 1,
  a: 1,
  v: 2,
  j: 2,
  y: 2,
  b: 2,
  w: 3,
  det: 3,
  p: 3,
  z: 4,
  r: 4,
  e: 4,
}

const W = 360
const num = (v: unknown, d = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : d
const isPt = (v: unknown): v is Pt =>
  Array.isArray(v) &&
  v.length === 2 &&
  v.every((n) => typeof n === 'number' && Number.isFinite(n))
const escXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const r2 = (n: number) => Math.round(n * 100) / 100

export function normalizeDiagram(raw: Record<string, unknown>): DiagramSpec {
  const v = Array.isArray(raw.view) ? raw.view.map(Number) : []
  const view: DiagramSpec['view'] =
    v.length === 4 && v.every(Number.isFinite) && v[1] > v[0] && v[3] > v[2]
      ? [v[0], v[1], v[2], v[3]]
      : [-5, 5, -5, 5]
  return {
    view,
    items: Array.isArray(raw.items)
      ? (raw.items.filter((i) => i && typeof i === 'object') as DiagramItem[])
      : [],
    alt: typeof raw.alt === 'string' ? raw.alt : '',
  }
}

function colorClass(item: DiagramItem): string {
  const sym = typeof item.sym === 'string' ? item.sym : ''
  const n = num(item.color ?? item.fill, 0) || SYM_COLOR[sym] || 0
  const parts = []
  if (n >= 1 && n <= 4) parts.push(`lx-c-${n}`)
  if (sym) parts.push(`lx-sym-${sym.replace(/[^\w-]/g, '')}`)
  return parts.join(' ')
}

/** Pure renderer: spec → SVG markup (accessible name from `alt`). */
export function renderDiagramSvg(spec: DiagramSpec): string {
  const [x0, x1, y0, y1] = spec.view
  const s = W / (x1 - x0)
  const H = Math.round((y1 - y0) * s)
  const X = (x: number) => r2((x - x0) * s)
  const Y = (y: number) => r2((y1 - y) * s)
  const out: string[] = []
  const labels: string[] = []
  const label = (p: Pt, text: unknown, cls: string, dx = 6, dy = -6) => {
    if (text === undefined || text === null || text === '') return
    labels.push(
      `<text x="${r2(X(p[0]) + dx)}" y="${r2(Y(p[1]) + dy)}" class="lx-dg__label ${cls}">${escXml(String(text))}</text>`,
    )
  }

  for (const item of spec.items) {
    const cls = colorClass(item)
    const dash = item.dashed ? ' stroke-dasharray="5 4"' : ''
    if ('grid' in item) {
      const step = num(item.grid, 1) > 0 ? num(item.grid, 1) : 1
      const lines: string[] = []
      for (let x = Math.ceil(x0 / step) * step; x <= x1 + 1e-9; x += step)
        lines.push(`M${X(x)} 0V${H}`)
      for (let y = Math.ceil(y0 / step) * step; y <= y1 + 1e-9; y += step)
        lines.push(`M0 ${Y(y)}H${W}`)
      out.push(`<path class="lx-dg__grid" d="${lines.join('')}"/>`)
    } else if ('axis' in item) {
      out.push(`<path class="lx-dg__axis" d="M0 ${Y(0)}H${W}M${X(0)} 0V${H}"/>`)
    } else if ('vector' in item && isPt(item.vector)) {
      const from = isPt(item.from) ? item.from : ([0, 0] as Pt)
      const to: Pt = [from[0] + item.vector[0], from[1] + item.vector[1]]
      const fx = X(from[0]),
        fy = Y(from[1]),
        tx = X(to[0]),
        ty = Y(to[1])
      const len = Math.hypot(tx - fx, ty - fy)
      if (len > 0.5) {
        const ux = (tx - fx) / len,
          uy = (ty - fy) / len
        const hs = Math.min(10, len * 0.4)
        const bx = tx - ux * hs,
          by = ty - uy * hs
        out.push(
          `<g class="lx-dg__vec ${cls}"><line x1="${fx}" y1="${fy}" x2="${r2(bx)}" y2="${r2(by)}"${dash}/>` +
            `<polygon points="${tx},${ty} ${r2(bx - uy * hs * 0.45)},${r2(by + ux * hs * 0.45)} ${r2(bx + uy * hs * 0.45)},${r2(by - ux * hs * 0.45)}"/></g>`,
        )
      }
      label(to, item.label, cls)
    } else if ('point' in item && isPt(item.point)) {
      out.push(
        `<circle class="lx-dg__pt ${cls}" cx="${X(item.point[0])}" cy="${Y(item.point[1])}" r="4"/>`,
      )
      label(item.point, item.label, cls)
    } else if (
      'segment' in item &&
      Array.isArray(item.segment) &&
      item.segment.length === 2 &&
      isPt(item.segment[0]) &&
      isPt(item.segment[1])
    ) {
      const [a, b] = item.segment as [Pt, Pt]
      out.push(
        `<line class="lx-dg__seg ${cls}" x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}"${dash}/>`,
      )
      label(b, item.label, cls)
    } else if (
      'line' in item &&
      Array.isArray(item.line) &&
      item.line.length === 3
    ) {
      // a*x + b*y = c, clipped to the view.
      const [a, b, c] = (item.line as unknown[]).map((n) => num(n))
      const pts: Pt[] = []
      if (Math.abs(b) > 1e-12) {
        for (const x of [x0, x1]) pts.push([x, (c - a * x) / b])
      } else if (Math.abs(a) > 1e-12) {
        for (const y of [y0, y1]) pts.push([c / a, y])
      }
      if (pts.length === 2) {
        out.push(
          `<line class="lx-dg__line ${cls}" x1="${X(pts[0][0])}" y1="${Y(pts[0][1])}" x2="${X(pts[1][0])}" y2="${Y(pts[1][1])}"${dash}/>`,
        )
        const mid: Pt = [
          (pts[0][0] + pts[1][0]) / 2,
          (pts[0][1] + pts[1][1]) / 2,
        ]
        label(mid, item.label, cls)
      }
    } else if ('polygon' in item && Array.isArray(item.polygon)) {
      const pts = (item.polygon as unknown[]).filter(isPt)
      if (pts.length >= 3) {
        const op = Math.min(1, Math.max(0, num(item.opacity, 0.18)))
        out.push(
          `<polygon class="lx-dg__poly ${cls}" fill-opacity="${op}" points="${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}"${dash}/>`,
        )
      }
    } else if ('circle' in item && isPt(item.circle)) {
      const r = Math.abs(num(item.r, 1)) * s
      out.push(
        `<circle class="lx-dg__circle ${cls}" cx="${X(item.circle[0])}" cy="${Y(item.circle[1])}" r="${r2(r)}"${dash}/>`,
      )
      label(item.circle, item.label, cls)
    } else if ('arc' in item && isPt(item.arc)) {
      // Angle mark at `arc` from direction `a` to direction `b` (vectors).
      const c = item.arc
      const a = isPt(item.a) ? item.a : ([1, 0] as Pt)
      const b = isPt(item.b) ? item.b : ([0, 1] as Pt)
      const rr = num(item.r, 0.6) * s
      const ta = Math.atan2(a[1], a[0])
      const tb = Math.atan2(b[1], b[0])
      const p = (t: number) =>
        `${r2(X(c[0]) + rr * Math.cos(t))} ${r2(Y(c[1]) - rr * Math.sin(t))}`
      let sweep = tb - ta
      while (sweep < 0) sweep += 2 * Math.PI
      const large = sweep > Math.PI ? 1 : 0
      out.push(
        `<path class="lx-dg__arc ${cls}" d="M${p(ta)}A${r2(rr)} ${r2(rr)} 0 ${large} 0 ${p(ta + sweep)}"/>`,
      )
      const mid = ta + sweep / 2
      label(
        [
          c[0] + (num(item.r, 0.6) + 0.3) * Math.cos(mid),
          c[1] + (num(item.r, 0.6) + 0.3) * Math.sin(mid),
        ],
        item.label,
        cls,
        -4,
        4,
      )
    } else if ('text' in item && isPt(item.at)) {
      label(item.at, item.text, cls, 0, 0)
    }
  }

  return (
    `<svg class="lx-dg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escXml(spec.alt)}" dir="ltr">` +
    out.join('') +
    labels.join('') +
    `</svg>`
  )
}
