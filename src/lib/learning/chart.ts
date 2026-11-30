/**
 * Data chart (Learning v2 P5-01). Pure SVG renderer used at build time for the
 * `chart` fence and in the browser for exam results and concept mastery.
 * Colours come from the `lx-c-N` classes, so both themes work with zero JS.
 */
export type ChartKind = 'bar' | 'hbar' | 'line' | 'scatter' | 'histogram'

export interface ChartSeries {
  name: string
  values: number[]
}

export interface ChartSpec {
  id: string
  kind: ChartKind
  x: string[]
  series: ChartSeries[]
  y: { min: number; max: number; unit: string }
  alt: string
}

const KINDS = new Set<ChartKind>([
  'bar',
  'hbar',
  'line',
  'scatter',
  'histogram',
])
const W = 480
const H = 260
const PAD = { t: 16, r: 12, b: 40, l: 44 }

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const r1 = (n: number) => Math.round(n * 10) / 10
const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : Number(v)

export function fmtValue(n: number): string {
  const r = Math.round(n * 100) / 100
  return Object.is(r, -0) ? '0' : String(r)
}

export function normalizeChart(raw: Record<string, unknown>): ChartSpec {
  const kind = KINDS.has(raw.kind as ChartKind)
    ? (raw.kind as ChartKind)
    : 'bar'
  const x = Array.isArray(raw.x) ? raw.x.map(String) : []
  const series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object')
    .map((s, i) => ({
      name: String(s.name ?? `#${i + 1}`),
      values: (Array.isArray(s.values) ? s.values : []).map(num),
    }))
    .filter((s) => s.values.length && s.values.every(Number.isFinite))
    .slice(0, 4)
  const all = series.flatMap((s) => s.values)
  const y = (raw.y && typeof raw.y === 'object' ? raw.y : {}) as Record<
    string,
    unknown
  >
  const dataMax = all.length ? Math.max(...all) : 1
  const dataMin = all.length ? Math.min(...all) : 0
  let min = Number.isFinite(num(y.min)) ? num(y.min) : Math.min(0, dataMin)
  let max = Number.isFinite(num(y.max)) ? num(y.max) : dataMax
  if (max <= min) max = min + 1
  if (!Number.isFinite(min)) min = 0
  return {
    id: String(raw.id ?? ''),
    kind,
    x,
    series,
    y: { min, max, unit: String(y.unit ?? '') },
    alt: String(raw.alt ?? ''),
  }
}

/** Four round ticks between min and max. */
export function ticks(min: number, max: number): number[] {
  const span = max - min
  const raw = span / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step)
    out.push(Math.round(v * 1e6) / 1e6)
  return out
}

function legend(spec: ChartSpec): string {
  if (spec.series.length < 2) return ''
  return spec.series
    .map(
      (s, i) =>
        `<g class="lx-c-${i + 1}"><rect class="lx-ch__key" x="${PAD.l + i * 110}" y="${H - 12}" width="10" height="10"/>` +
        `<text class="lx-ch__lbl" x="${PAD.l + i * 110 + 14}" y="${H - 3}" dir="auto">${escXml(s.name)}</text></g>`,
    )
    .join('')
}

export function renderChartSvg(spec: ChartSpec): string {
  const aria = escXml(spec.alt || spec.series.map((s) => s.name).join(', '))
  const open = `<svg class="lx-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}" dir="ltr">`
  if (!spec.series.length) return `${open}</svg>`
  const n = Math.max(spec.x.length, ...spec.series.map((s) => s.values.length))
  const label = (i: number) => spec.x[i] ?? String(i + 1)
  const unit = spec.y.unit
  const { min, max } = spec.y
  const parts: string[] = []

  if (spec.kind === 'hbar') {
    const left = 132
    const plotW = W - left - PAD.r - 36
    const rowH = (H - PAD.t - 24) / n
    const sx = (v: number) => r1(left + ((v - min) / (max - min)) * plotW)
    const bh = (rowH * 0.7) / spec.series.length
    for (let i = 0; i < n; i++) {
      const y0 = PAD.t + i * rowH
      parts.push(
        `<text class="lx-ch__lbl" x="${left - 8}" y="${r1(y0 + rowH / 2 + 4)}" text-anchor="end" dir="auto">${escXml(label(i))}</text>`,
      )
      spec.series.forEach((s, k) => {
        const v = s.values[i]
        if (!Number.isFinite(v)) return
        const y = r1(y0 + rowH * 0.15 + k * bh)
        parts.push(
          `<g class="lx-c-${k + 1}"><rect class="lx-ch__bar" x="${sx(min)}" y="${y}" width="${r1(Math.max(0, sx(v) - sx(min)))}" height="${r1(bh)}"><title>${escXml(`${label(i)}: ${fmtValue(v)}${unit}`)}</title></rect>` +
            `<text class="lx-ch__val" x="${r1(sx(v) + 4)}" y="${r1(y + bh / 2 + 4)}">${fmtValue(v)}${escXml(unit)}</text></g>`,
        )
      })
    }
    parts.push(`<path class="lx-ch__axis" d="M${sx(min)} ${PAD.t}V${H - 24}"/>`)
    return `${open}${parts.join('')}${legend(spec)}</svg>`
  }

  const plotW = W - PAD.l - PAD.r
  const plotH = H - PAD.t - PAD.b
  const sy = (v: number) =>
    r1(PAD.t + plotH - ((v - min) / (max - min)) * plotH)
  for (const t of ticks(min, max)) {
    parts.push(
      `<path class="lx-ch__grid" d="M${PAD.l} ${sy(t)}H${W - PAD.r}"/>` +
        `<text class="lx-ch__tick" x="${PAD.l - 6}" y="${sy(t) + 4}" text-anchor="end">${fmtValue(t)}${escXml(unit)}</text>`,
    )
  }
  const slot = plotW / n
  const cx = (i: number) => r1(PAD.l + slot * (i + 0.5))
  for (let i = 0; i < n; i++)
    parts.push(
      `<text class="lx-ch__lbl" x="${cx(i)}" y="${H - PAD.b + 16}" text-anchor="middle" dir="auto">${escXml(label(i))}</text>`,
    )

  if (spec.kind === 'bar' || spec.kind === 'histogram') {
    const group = spec.kind === 'histogram' ? slot : slot * 0.72
    const bw = group / spec.series.length
    const base = sy(Math.max(min, Math.min(0, max)))
    spec.series.forEach((s, k) => {
      const g: string[] = []
      s.values.forEach((v, i) => {
        const x = r1(PAD.l + slot * i + (slot - group) / 2 + k * bw)
        const top = Math.min(sy(v), base)
        const h = Math.abs(sy(v) - base)
        g.push(
          `<rect class="lx-ch__bar" x="${x}" y="${r1(top)}" width="${r1(bw - (spec.kind === 'histogram' ? 0 : 2))}" height="${r1(h)}"><title>${escXml(`${label(i)}: ${fmtValue(v)}${unit}`)}</title></rect>`,
        )
        if (spec.series.length === 1 && n <= 12)
          g.push(
            `<text class="lx-ch__val" x="${r1(x + bw / 2)}" y="${r1(top - 4)}" text-anchor="middle">${fmtValue(v)}</text>`,
          )
      })
      parts.push(`<g class="lx-c-${k + 1}">${g.join('')}</g>`)
    })
  } else {
    spec.series.forEach((s, k) => {
      const pts = s.values.map((v, i) => `${cx(i)},${sy(v)}`)
      const dots = s.values
        .map(
          (v, i) =>
            `<circle class="lx-ch__dot" cx="${cx(i)}" cy="${sy(v)}" r="3.5"><title>${escXml(`${label(i)}: ${fmtValue(v)}${unit}`)}</title></circle>`,
        )
        .join('')
      parts.push(
        `<g class="lx-c-${k + 1}">${spec.kind === 'line' ? `<polyline class="lx-ch__line" points="${pts.join(' ')}"/>` : ''}${dots}</g>`,
      )
    })
  }
  parts.push(
    `<path class="lx-ch__axis" d="M${PAD.l} ${PAD.t}V${PAD.t + plotH}H${W - PAD.r}"/>`,
  )
  return `${open}${parts.join('')}${legend(spec)}</svg>`
}
