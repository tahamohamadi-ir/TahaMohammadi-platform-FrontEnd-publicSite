/**
 * `signal` widget model (Learning v2 P6-07): a short EEG-like trace built
 * from sines, seeded noise and optional artifacts; an ideal band filter in
 * the frequency domain; the amplitude spectrum with the EEG bands; and
 * sampling at a chosen rate with the alias each component turns into.
 * Pure and deterministic, so the build-time SVG and the live one agree.
 */

export const N = 512
export const W = 480
export const H = 170
const PAD = 26

export const BANDS = [
  { id: 'delta', sym: 'δ', lo: 0.5, hi: 4 },
  { id: 'theta', sym: 'θ', lo: 4, hi: 8 },
  { id: 'alpha', sym: 'α', lo: 8, hi: 12 },
  { id: 'beta', sym: 'β', lo: 12, hi: 30 },
  { id: 'gamma', sym: 'γ', lo: 30, hi: 100 },
] as const
export type BandId = (typeof BANDS)[number]['id']

export const FILTERS = [
  'none',
  'delta',
  'theta',
  'alpha',
  'beta',
  'gamma',
  'notch',
  'lowpass',
  'highpass',
] as const
export type FilterKind = (typeof FILTERS)[number]

export const ARTIFACTS = ['blink', 'line', 'muscle'] as const
export type Artifact = (typeof ARTIFACTS)[number]

export const CONTROLS = [
  'amps',
  'freqs',
  'noise',
  'filter',
  'artifacts',
  'sampling',
] as const
export type Control = (typeof CONTROLS)[number]

export interface SignalComp {
  f: number
  a: number
  phase: number
  label: string
}

export interface SignalConfig {
  id: string
  comps: SignalComp[]
  noise: number
  duration: number
  view: 'time' | 'spectrum' | 'both'
  bands: boolean
  filter: FilterKind
  cutoff: number
  line: number
  artifacts: Artifact[]
  sampling: number | null
  controls: Control[]
  fmax: number
  /** Fixed y range of the time plot, so the axis holds still while playing. */
  ymax: number
  /** A cursor sweeps the trace like an EEG monitor (JS only). */
  sweep: boolean
  /** Each component drawn on its own row above their sum. */
  stack: boolean
  alt: string
}

/** What the reader can change; the build renders `initialState(cfg)`. */
export interface SignalState {
  amps: number[]
  freqs: number[]
  noise: number
  filter: FilterKind
  artifacts: Artifact[]
  sampling: number | null
}

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

export function normalizeSignal(raw: Record<string, unknown>): {
  cfg: SignalConfig
  errors: string[]
} {
  const errors: string[] = []
  const comps: SignalComp[] = []
  const list = raw.components
  if (!Array.isArray(list) || !list.length || list.length > 6)
    errors.push('components must be a list of 1 to 6 { f, a } sines')
  else
    list.forEach((c, i) => {
      const o = (c ?? {}) as Record<string, unknown>
      const f = o.f
      const a = o.a ?? 1
      if (!isNum(f) || f < 0 || f > 120 || !isNum(a) || a < 0 || a > 100) {
        errors.push(
          `components[${i}] needs f in 0..120 Hz and a in 0..100 (amplitude)`,
        )
        return
      }
      const phase = o.phase ?? 0
      comps.push({
        f,
        a,
        phase: isNum(phase) ? phase : 0,
        label: String(o.label ?? ''),
      })
    })
  const noise = raw.noise ?? 0
  if (!isNum(noise) || noise < 0 || noise > 50)
    errors.push('noise must be a number from 0 to 50')
  const duration = raw.duration ?? 2
  if (!isNum(duration) || duration < 0.5 || duration > 4)
    errors.push('duration must be 0.5 to 4 seconds')
  const view = raw.view ?? 'both'
  if (view !== 'time' && view !== 'spectrum' && view !== 'both')
    errors.push('view must be time, spectrum or both')
  const filter = (raw.filter ?? 'none') as FilterKind
  if (!FILTERS.includes(filter))
    errors.push(`filter must be one of ${FILTERS.join(', ')}`)
  const line = raw.line ?? 50
  if (line !== 50 && line !== 60) errors.push('line must be 50 or 60 (Hz)')
  const cutoff = raw.cutoff ?? 30
  if (!isNum(cutoff) || cutoff <= 0 || cutoff > 120)
    errors.push('cutoff must be a frequency in 0..120 Hz')
  const artifacts: Artifact[] = []
  if (raw.artifacts !== undefined) {
    if (!Array.isArray(raw.artifacts))
      errors.push(`artifacts must be a list of ${ARTIFACTS.join(', ')}`)
    else
      for (const a of raw.artifacts)
        if (ARTIFACTS.includes(a as Artifact)) artifacts.push(a as Artifact)
        else errors.push(`unknown artifact '${String(a)}'`)
  }
  let sampling: number | null = null
  if (raw.sampling !== undefined) {
    if (!isNum(raw.sampling) || raw.sampling < 2 || raw.sampling > 200)
      errors.push('sampling must be a rate in 2..200 Hz')
    else sampling = raw.sampling
  }
  const fs = N / (isNum(duration) ? duration : 2)
  const maxF = Math.max(
    0,
    ...comps.map((c) => c.f),
    artifacts.includes('line') ? (line as number) : 0,
  )
  if (maxF >= fs / 2)
    errors.push(
      `with duration ${String(duration)} s the trace holds frequencies below ${fs / 2} Hz`,
    )
  let controls: Control[] = []
  if (raw.controls === undefined) {
    controls = ['amps', 'filter']
    if (artifacts.length) controls.push('artifacts')
    if (sampling) controls.push('sampling')
  } else if (!Array.isArray(raw.controls))
    errors.push(`controls must be a list of ${CONTROLS.join(', ')}`)
  else
    for (const c of raw.controls)
      if (CONTROLS.includes(c as Control)) controls.push(c as Control)
      else errors.push(`unknown control '${String(c)}'`)
  if (controls.includes('sampling') && !sampling)
    errors.push('the sampling control needs a starting sampling rate')
  const fmax =
    raw.fmax ?? Math.min(fs / 2, Math.max(40, Math.ceil((maxF + 6) / 10) * 10))
  if (!isNum(fmax) || fmax < 5 || fmax > fs / 2)
    errors.push(`fmax must be 5 to ${fs / 2} Hz`)
  for (const k of ['sweep', 'stack'])
    if (raw[k] !== undefined && typeof raw[k] !== 'boolean')
      errors.push(`${k} must be true or false`)

  const cfg: SignalConfig = {
    id: String(raw.id ?? ''),
    comps,
    noise: isNum(noise) ? noise : 0,
    duration: isNum(duration) ? duration : 2,
    view: view as SignalConfig['view'],
    bands: raw.bands === true,
    filter: FILTERS.includes(filter) ? filter : 'none',
    cutoff: isNum(cutoff) ? cutoff : 30,
    line: line === 60 ? 60 : 50,
    artifacts,
    sampling,
    controls,
    fmax: isNum(fmax) ? fmax : 40,
    ymax: 1,
    sweep: raw.sweep === true,
    stack: raw.stack === true,
    alt: typeof raw.alt === 'string' ? raw.alt : '',
  }
  if (!errors.length) {
    // Room for every component at its largest slider value, plus noise.
    const st = initialState(cfg)
    if (controls.includes('amps')) st.amps = st.amps.map((a) => a * 2)
    st.noise = Math.max(st.noise, controls.includes('noise') ? 2 : 0)
    const peak = Math.max(...synth(cfg, st).map(Math.abs), 1e-6)
    cfg.ymax = niceUp(peak * 1.08)
  }
  return { cfg, errors }
}

export function initialState(cfg: SignalConfig): SignalState {
  return {
    amps: cfg.comps.map((c) => c.a),
    freqs: cfg.comps.map((c) => c.f),
    noise: cfg.noise,
    filter: cfg.filter,
    artifacts: [...cfg.artifacts],
    sampling: cfg.sampling,
  }
}

function niceUp(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10])
    if (m * p >= v) return m * p
  return 10 * p
}

/** Seeded PRNG (mulberry32) and a seed from the widget id. */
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
function gauss(r: () => number): number {
  const u = Math.max(r(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}

/** The unfiltered trace, N samples over `duration`. */
export function synth(cfg: SignalConfig, st: SignalState): number[] {
  const dt = cfg.duration / N
  const r = rng(seedOf(cfg.id))
  const noise = Array.from({ length: N }, () => gauss(r))
  const scale = Math.max(1, ...cfg.comps.map((c) => c.a))
  const out: number[] = []
  for (let i = 0; i < N; i++) {
    const t = i * dt
    let y = 0
    cfg.comps.forEach((c, k) => {
      y += st.amps[k] * Math.sin(2 * Math.PI * st.freqs[k] * t + c.phase)
    })
    y += st.noise * noise[i]
    if (st.artifacts.includes('blink'))
      for (const at of [0.28, 0.74])
        y += 4 * scale * Math.exp(-(((t - at * cfg.duration) / 0.09) ** 2))
    if (st.artifacts.includes('line'))
      y += 0.6 * scale * Math.sin(2 * Math.PI * cfg.line * t)
    if (st.artifacts.includes('muscle')) {
      const w = Math.exp(-(((t / cfg.duration - 0.5) / 0.08) ** 4))
      let m = 0
      for (const f of [33, 39, 46, 53, 61])
        if (f < N / cfg.duration / 2)
          m += Math.sin(2 * Math.PI * f * t + f * 1.7)
      y += 0.7 * scale * w * m
    }
    out.push(y)
  }
  return out
}

/** In-place radix-2 FFT (N is a power of two). */
function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const xr = re[b] * cr - im[b] * ci
        const xi = re[b] * ci + im[b] * cr
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
        const t = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = t
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n
      im[i] /= n
    }
}

/** The pass band of a filter, or null for no filter. */
export function passBand(
  cfg: SignalConfig,
  kind: FilterKind,
): { lo: number; hi: number; stop?: boolean } | null {
  if (kind === 'none') return null
  const band = BANDS.find((b) => b.id === kind)
  if (band) return { lo: band.lo, hi: band.hi }
  if (kind === 'lowpass') return { lo: 0, hi: cfg.cutoff }
  if (kind === 'highpass') return { lo: cfg.cutoff, hi: Infinity }
  return { lo: cfg.line - 1.5, hi: cfg.line + 1.5, stop: true }
}

export interface Analysis {
  raw: number[]
  shown: number[]
  /** Amplitude per frequency bin, of the shown (filtered) trace. */
  spectrum: number[]
  df: number
}

/** Synthesize, filter (ideal, in the frequency domain) and analyse. */
export function analyse(cfg: SignalConfig, st: SignalState): Analysis {
  const raw = synth(cfg, st)
  const re = Float64Array.from(raw)
  const im = new Float64Array(N)
  fft(re, im)
  const df = 1 / cfg.duration
  const band = passBand(cfg, st.filter)
  if (band)
    for (let k = 0; k < N; k++) {
      const f = Math.min(k, N - k) * df
      const inside = f >= band.lo && f <= band.hi
      if (band.stop ? inside : !inside) {
        re[k] = 0
        im[k] = 0
      }
    }
  const spectrum: number[] = []
  for (let k = 0; k <= N / 2; k++)
    spectrum.push(((k === 0 ? 1 : 2) * Math.hypot(re[k], im[k])) / N)
  let shown = raw
  if (band) {
    fft(re, im, true)
    shown = Array.from(re)
  }
  return { raw, shown, spectrum, df }
}

/** Band powers (sum of squared amplitudes) of a spectrum. */
export function bandPower(a: Analysis): Record<BandId, number> {
  const out = {} as Record<BandId, number>
  for (const b of BANDS) {
    let p = 0
    a.spectrum.forEach((v, k) => {
      const f = k * a.df
      if (f >= b.lo && f < b.hi) p += v * v
    })
    out[b.id] = p
  }
  return out
}

export function strongestBand(a: Analysis): BandId | null {
  const p = bandPower(a)
  let best: BandId | null = null
  let max = 0
  for (const b of BANDS)
    if (p[b.id] > max) {
      max = p[b.id]
      best = b.id
    }
  const total = Object.values(p).reduce((s, v) => s + v, 0)
  return best && max > 0.05 * total && max > 1e-9 ? best : null
}

/** The frequency a component of `f` Hz shows up as when sampled at `fs`. */
export function alias(f: number, fs: number): number {
  const r = f - fs * Math.round(f / fs)
  return Math.round(Math.abs(r) * 100) / 100
}

const r1 = (n: number) => Math.round(n * 10) / 10

function path(
  ys: number[],
  x: (i: number) => number,
  y: (v: number) => number,
) {
  let d = ''
  ys.forEach((v, i) => {
    d += `${i ? 'L' : 'M'}${r1(x(i))} ${r1(y(v))}`
  })
  return d
}

/** Time plot: the shown trace, the raw one faintly under a filter, samples. */
export function renderTimeSvg(
  cfg: SignalConfig,
  st: SignalState,
  a: Analysis,
  labels: { time: string },
): string {
  const x = (i: number) => PAD + ((W - 2 * PAD) * i) / (N - 1)
  const y = (v: number) => H / 2 - (v / cfg.ymax) * (H / 2 - 12)
  const parts: string[] = []
  let grid = ''
  let ticks = ''
  const step = cfg.duration <= 1 ? 0.25 : 0.5
  for (let t = 0; t <= cfg.duration + 1e-9; t += step) {
    const px = r1(PAD + ((W - 2 * PAD) * t) / cfg.duration)
    grid += `M${px} 8V${H - 8}`
    ticks += `<text x="${px}" y="${H + 4}">${Math.round(t * 100) / 100}</text>`
  }
  parts.push(`<path class="lx-plot__grid" d="${grid}"/>`)
  parts.push(`<path class="lx-plot__axis" d="M${PAD} ${H / 2}H${W - PAD}"/>`)
  parts.push(
    `<g class="lx-plot__ticks">${ticks}<text x="${W - PAD}" y="${H + 18}" class="is-end">${escXml(labels.time)}</text></g>`,
  )
  const clip = `lx-sg-clip-${escXml(cfg.id)}`
  if (cfg.sweep)
    parts.push(
      `<clipPath id="${clip}"><rect class="lx-sg__clip" x="0" y="0" width="${W}" height="${H}"/></clipPath>`,
    )
  parts.push(
    `<g class="lx-sg__data"${cfg.sweep ? ` clip-path="url(#${clip})"` : ''}>`,
  )
  if (st.filter !== 'none')
    parts.push(`<path class="lx-sg__raw" d="${path(a.raw, x, y)}"/>`)
  parts.push(`<path class="lx-sg__trace" d="${path(a.shown, x, y)}"/>`)
  if (st.sampling) {
    const fs = st.sampling
    const clean = (t: number, alias_ = false) =>
      cfg.comps.reduce(
        (s, c, k) =>
          s +
          st.amps[k] *
            Math.sin(
              2 *
                Math.PI *
                (alias_ ? alias(st.freqs[k], fs) : st.freqs[k]) *
                t +
                // A folded component flips phase when it lands on the
                // negative side; the sign keeps the curve through the dots.
                (alias_ && st.freqs[k] - fs * Math.round(st.freqs[k] / fs) < 0
                  ? -c.phase + Math.PI
                  : c.phase),
            ),
        0,
      )
    const tx = (t: number) => PAD + ((W - 2 * PAD) * t) / cfg.duration
    let recon = ''
    for (let i = 0; i <= 300; i++) {
      const t = (cfg.duration * i) / 300
      recon += `${i ? 'L' : 'M'}${r1(tx(t))} ${r1(y(clean(t, true)))}`
    }
    parts.push(`<path class="lx-sg__alias" d="${recon}"/>`)
    let dots = ''
    for (let t = 0; t <= cfg.duration + 1e-9; t += 1 / fs)
      dots += `<circle cx="${r1(tx(t))}" cy="${r1(y(clean(t)))}" r="3"/>`
    parts.push(`<g class="lx-sg__dots">${dots}</g>`)
  }
  parts.push('</g>')
  if (cfg.sweep)
    parts.push(`<path class="lx-sg__cursor" d="M${PAD} 8V${H - 8}"/>`)
  return `<svg class="lx-sg__svg" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="${escXml(cfg.alt)}">${parts.join('')}</svg>`
}

/** Spectrum: amplitude per frequency up to fmax, with the EEG bands. */
export function renderSpectrumSvg(
  cfg: SignalConfig,
  st: SignalState,
  a: Analysis,
  labels: { freq: string },
): string {
  const top = Math.max(
    ...cfg.comps.map((c, k) => st.amps[k] || c.a),
    ...a.spectrum.slice(1).map((v) => v),
    1e-6,
  )
  const ymax = niceUp(top * 1.1)
  const x = (f: number) => PAD + ((W - 2 * PAD) * f) / cfg.fmax
  const y = (v: number) => H - 8 - ((H - 20) * v) / ymax
  const parts: string[] = []
  if (cfg.bands)
    BANDS.forEach((b, i) => {
      if (b.lo >= cfg.fmax) return
      const x0 = r1(x(b.lo))
      const x1 = r1(x(Math.min(b.hi, cfg.fmax)))
      parts.push(
        `<g class="lx-sg__band lx-sg__band--${i + 1}"><rect x="${x0}" y="8" width="${r1(x1 - x0)}" height="${H - 16}"/><text x="${r1((x0 + x1) / 2)}" y="20">${b.sym}</text></g>`,
      )
    })
  const band = passBand(cfg, st.filter)
  if (band) {
    const lo = Math.max(0, band.lo)
    const hi = Math.min(cfg.fmax, band.hi)
    if (hi > lo)
      parts.push(
        `<rect class="lx-sg__pass${band.stop ? ' is-stop' : ''}" x="${r1(x(lo))}" y="8" width="${r1(x(hi) - x(lo))}" height="${H - 16}"/>`,
      )
  }
  let ticks = ''
  let grid = ''
  const step = cfg.fmax > 60 ? 20 : 10
  for (let f = 0; f <= cfg.fmax + 1e-9; f += step) {
    const px = r1(x(f))
    grid += `M${px} 8V${H - 8}`
    ticks += `<text x="${px}" y="${H + 4}">${f}</text>`
  }
  parts.push(`<path class="lx-plot__grid" d="${grid}"/>`)
  parts.push(`<path class="lx-plot__axis" d="M${PAD} ${H - 8}H${W - PAD}"/>`)
  parts.push(
    `<g class="lx-plot__ticks">${ticks}<text x="${W - PAD}" y="${H + 18}" class="is-end">${escXml(labels.freq)}</text></g>`,
  )
  let d = ''
  a.spectrum.forEach((v, k) => {
    const f = k * a.df
    if (f > cfg.fmax) return
    d += `M${r1(x(f))} ${H - 8}V${r1(Math.max(8, y(v)))}`
  })
  parts.push(`<path class="lx-sg__bins" d="${d}"/>`)
  return `<svg class="lx-sg__svg" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="${escXml(cfg.alt)}">${parts.join('')}</svg>`
}

/** x of a time (s) in the time plot, for the sweep cursor. */
export const timeX = (cfg: SignalConfig, t: number) =>
  PAD + ((W - 2 * PAD) * t) / cfg.duration

const ROW = 34
/**
 * Components on their own rows, then their sum. `upto` limits the sum to
 * the first components (the build-up animation); the newest row is marked.
 */
export function renderStackSvg(
  cfg: SignalConfig,
  st: SignalState,
  upto = cfg.comps.length,
): string {
  const n = cfg.comps.length
  const sumH = 70
  const h = n * ROW + sumH + 10
  const x = (i: number) => PAD + ((W - 2 * PAD - 48) * i) / 300
  const amp = Math.max(...st.amps, 1e-6)
  const total = Math.max(
    st.amps.reduce((a, b) => a + b, 0),
    1e-6,
  )
  const wave = (k: number, t: number) =>
    st.amps[k] * Math.sin(2 * Math.PI * st.freqs[k] * t + cfg.comps[k].phase)
  const parts: string[] = []
  cfg.comps.forEach((_, k) => {
    const y0 = k * ROW + ROW / 2 + 2
    let d = ''
    for (let i = 0; i <= 300; i++) {
      const t = (cfg.duration * i) / 300
      d += `${i ? 'L' : 'M'}${r1(x(i))} ${r1(y0 - (wave(k, t) / amp) * (ROW / 2 - 4))}`
    }
    const cls =
      k >= upto ? ' is-off' : k === upto - 1 && upto < n ? ' is-new' : ''
    parts.push(
      `<g class="lx-sg__row lx-sg__row--${(k % 4) + 1}${cls}">` +
        `<text x="${PAD - 8}" y="${y0 + 4}" class="is-end">${k ? '+' : ''}</text>` +
        `<path d="${d}"/><text x="${W - 4}" y="${y0 + 4}" class="is-end">${r1(st.freqs[k])} Hz</text></g>`,
    )
  })
  const y0 = n * ROW + sumH / 2 + 6
  let d = ''
  for (let i = 0; i <= 300; i++) {
    const t = (cfg.duration * i) / 300
    let v = 0
    for (let k = 0; k < Math.min(upto, n); k++) v += wave(k, t)
    d += `${i ? 'L' : 'M'}${r1(x(i))} ${r1(y0 - (v / total) * (sumH / 2 - 4))}`
  }
  parts.push(
    `<path class="lx-plot__axis" d="M${PAD} ${n * ROW + 4}H${W - PAD - 48}"/>` +
      `<g class="lx-sg__sum"><text x="${PAD - 8}" y="${y0 + 4}" class="is-end">=</text><path d="${d}"/></g>`,
  )
  return `<svg class="lx-sg__svg lx-sg__stacksvg" viewBox="0 0 ${W} ${h}" aria-hidden="true">${parts.join('')}</svg>`
}

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Band a frequency falls in, or null below delta. */
export function bandOf(f: number): BandId | null {
  return BANDS.find((b) => f >= b.lo && f < b.hi)?.id ?? null
}

const fill = (s: string, v: Record<string, string>) =>
  (s ?? '').replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '')

/** The readout under the plots; `n` formats a number for the page locale. */
export function signalStatus(
  t: Record<string, string>,
  cfg: SignalConfig,
  st: SignalState,
  a: Analysis,
  n: (v: number) => string,
): string {
  if (st.sampling) {
    const fs = st.sampling
    const folded = st.freqs.filter((f) => f >= fs / 2)
    return folded.length
      ? folded
          .map((f) =>
            fill(t.sgAlias, { f: n(f), fs: n(fs), a: n(alias(f, fs)) }),
          )
          .join(' ')
      : fill(t.sgNyquist, { fs: n(fs), n: n(fs / 2) })
  }
  if (!cfg.bands && !passBand(cfg, st.filter)) return ''
  const b = strongestBand(a)
  if (!b) return ''
  const i = BANDS.findIndex((x) => x.id === b)
  return fill(t.sgStrongest, {
    b: (t.sgBands ?? '').split(',')[i] ?? b,
    lo: n(BANDS[i].lo),
    hi: n(BANDS[i].hi),
  })
}
