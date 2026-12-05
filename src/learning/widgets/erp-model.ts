/**
 * `erp` widget model (Learning v2 P6-07 motion): an event-related potential
 * hidden in ongoing EEG, and the average of more and more trials pulling it
 * out (noise falls as 1/√n). Pure and seeded, so the build-time SVG and the
 * live one agree. Times are in ms around the stimulus, voltages in µV.
 */

export const W = 480
export const H = 200
const PAD = 34
export const T0 = -100
export const T1 = 600
const DT = 2
export const SAMPLES = (T1 - T0) / DT + 1

export interface ErpPeak {
  t: number
  a: number
  w: number
  label: string
}

/** A textbook visual ERP: P1, N1 and a late P3. */
export const DEFAULT_PEAKS: ErpPeak[] = [
  { t: 100, a: 3, w: 16, label: 'P1' },
  { t: 170, a: -5, w: 20, label: 'N1' },
  { t: 330, a: 8, w: 60, label: 'P3' },
]

export interface ErpConfig {
  id: string
  trials: number
  noise: number
  peaks: ErpPeak[]
  /** Start the slider (and the static figure) at this many trials. */
  start: number
  ymax: number
  alt: string
}

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

export function normalizeErp(raw: Record<string, unknown>): {
  cfg: ErpConfig
  errors: string[]
} {
  const errors: string[] = []
  const trials = raw.trials ?? 64
  if (!isNum(trials) || !Number.isInteger(trials) || trials < 2 || trials > 400)
    errors.push('trials must be a whole number from 2 to 400')
  const noise = raw.noise ?? 10
  if (!isNum(noise) || noise < 0 || noise > 50)
    errors.push('noise must be 0 to 50 (µV)')
  const peaks: ErpPeak[] = []
  if (raw.peaks === undefined) peaks.push(...DEFAULT_PEAKS)
  else if (
    !Array.isArray(raw.peaks) ||
    !raw.peaks.length ||
    raw.peaks.length > 6
  )
    errors.push('peaks must be a list of 1 to 6 { t, a, w, label }')
  else
    raw.peaks.forEach((p, i) => {
      const o = (p ?? {}) as Record<string, unknown>
      const w = o.w ?? 20
      if (
        !isNum(o.t) ||
        o.t < 0 ||
        o.t > T1 - 20 ||
        !isNum(o.a) ||
        Math.abs(o.a) > 30 ||
        !isNum(w) ||
        w < 5 ||
        w > 150
      ) {
        errors.push(
          `peaks[${i}] needs t in 0..${T1 - 20} ms, a in -30..30 µV and w in 5..150 ms`,
        )
        return
      }
      peaks.push({ t: o.t, a: o.a, w, label: String(o.label ?? '') })
    })
  const n = isNum(trials) ? Math.round(trials) : 64
  const start = raw.start ?? n
  if (!isNum(start) || start < 1 || start > n)
    errors.push('start must be 1 to trials')
  const cfg: ErpConfig = {
    id: String(raw.id ?? ''),
    trials: n,
    noise: isNum(noise) ? noise : 10,
    peaks,
    start: isNum(start) ? Math.round(Math.min(n, Math.max(1, start))) : n,
    ymax: 1,
    alt: typeof raw.alt === 'string' ? raw.alt : '',
  }
  const top = Math.max(...peaks.map((p) => Math.abs(p.a)), 1)
  cfg.ymax = niceUp(top + 1.6 * cfg.noise)
  return { cfg, errors }
}

function niceUp(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10])
    if (m * p >= v) return m * p
  return 10 * p
}

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function seedOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export const timeOf = (i: number) => T0 + i * DT

/** The true response at each sample. */
export function wave(cfg: ErpConfig): number[] {
  return Array.from({ length: SAMPLES }, (_, i) => {
    const t = timeOf(i)
    return cfg.peaks.reduce(
      (s, p) => s + p.a * Math.exp(-0.5 * ((t - p.t) / p.w) ** 2),
      0,
    )
  })
}

/**
 * Every trial: the response plus ongoing activity (a few random rhythms
 * between 4 and 20 Hz) and white noise, about `noise` µV standard deviation.
 */
export function trials(cfg: ErpConfig): number[][] {
  const base = wave(cfg)
  const r = rng(seedOf(cfg.id))
  const out: number[][] = []
  for (let k = 0; k < cfg.trials; k++) {
    const rhythms = Array.from({ length: 5 }, () => ({
      f: 4 + 16 * r(),
      ph: 2 * Math.PI * r(),
      a: 0.4 + r(),
    }))
    const norm = Math.sqrt(rhythms.reduce((s, x) => s + x.a * x.a, 0) / 2)
    out.push(
      base.map((v, i) => {
        const t = timeOf(i) / 1000
        let n = 0
        for (const x of rhythms)
          n += x.a * Math.sin(2 * Math.PI * x.f * t + x.ph)
        const u = Math.max(r(), 1e-12)
        const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
        return v + cfg.noise * (0.8 * (n / norm) + 0.6 * g)
      }),
    )
  }
  return out
}

/** Running averages: `avg[n - 1]` is the mean of the first n trials. */
export function average(all: number[][], n: number): number[] {
  const out = new Array<number>(SAMPLES).fill(0)
  for (let k = 0; k < n; k++)
    for (let i = 0; i < SAMPLES; i++) out[i] += all[k][i]
  return out.map((v) => v / n)
}

/** Remaining noise as a percentage of one trial's. */
export const noiseLeft = (n: number) => Math.round(100 / Math.sqrt(n))

const r1 = (n: number) => Math.round(n * 10) / 10

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export interface ErpLabels {
  time: string
}

/**
 * The plot: a few single trials faintly, the true response dashed, the
 * average of the first `n` trials bold, peak names at the true peaks.
 */
export function renderErpSvg(
  cfg: ErpConfig,
  all: number[][],
  n: number,
  labels: ErpLabels,
): string {
  const x = (t: number) => PAD + ((W - PAD - 10) * (t - T0)) / (T1 - T0)
  const mid = (H - 22) / 2 + 4
  const y = (v: number) =>
    r1(
      mid -
        (Math.max(-cfg.ymax, Math.min(cfg.ymax, v)) / cfg.ymax) * (mid - 10),
    )
  const line = (ys: number[]) =>
    ys.map((v, i) => `${i ? 'L' : 'M'}${r1(x(timeOf(i)))} ${y(v)}`).join('')
  const parts: string[] = []
  let grid = ''
  let ticks = ''
  for (let t = T0; t <= T1; t += 100) {
    grid += `M${r1(x(t))} 8V${H - 22}`
    ticks += `<text x="${r1(x(t))}" y="${H - 8}">${t}</text>`
  }
  ticks +=
    `<text x="${PAD - 4}" y="${y(cfg.ymax) + 8}" class="is-end">${cfg.ymax}</text>` +
    `<text x="${PAD - 4}" y="${y(-cfg.ymax)}" class="is-end">−${cfg.ymax}</text>` +
    `<text x="${PAD + 4}" y="${y(cfg.ymax) + 22}" class="is-start">µV</text>` +
    `<text x="${W - 10}" y="${H + 8}" class="is-end">${escXml(labels.time)}</text>`
  parts.push(
    `<path class="lx-plot__grid" d="${grid}"/>`,
    `<path class="lx-plot__axis" d="M${PAD} ${mid}H${W - 10}"/>`,
    `<path class="lx-erp__stim" d="M${r1(x(0))} 8V${H - 22}"/>`,
    `<g class="lx-plot__ticks">${ticks}</g>`,
  )
  const shown = Math.min(3, n)
  for (let k = n - shown; k < n; k++)
    parts.push(`<path class="lx-erp__trial" d="${line(all[k])}"/>`)
  parts.push(`<path class="lx-erp__true" d="${line(wave(cfg))}"/>`)
  parts.push(`<path class="lx-erp__avg" d="${line(average(all, n))}"/>`)
  for (const p of cfg.peaks)
    if (p.label)
      parts.push(
        `<text class="lx-erp__peak" x="${r1(x(p.t))}" y="${p.a >= 0 ? y(p.a) - 8 : y(p.a) + 16}">${escXml(p.label)}</text>`,
      )
  return `<svg class="lx-erp__svg" viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="${escXml(cfg.alt)}">${parts.join('')}</svg>`
}
