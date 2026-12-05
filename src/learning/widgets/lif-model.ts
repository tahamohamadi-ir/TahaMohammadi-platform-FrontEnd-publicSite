/**
 * `lif` widget model (Learning v2 P6-07): a leaky integrate-and-fire neuron.
 *
 *   τ dV/dt = −(V − V_rest) + R·I(t);  V ≥ V_th → spike, V = V_reset,
 *   then a refractory pause.
 *
 * Units: mV, ms, nA and MΩ (so R·I is in mV). Pure and deterministic (Euler,
 * dt = 0.05 ms, seeded noise); the build-time SVG and the live one agree.
 */

export const W = 480
export const H = 200
const PAD = 34
const DT = 0.05

export const LIF_CONTROLS = ['current', 'tau', 'threshold', 'noise'] as const
export type LifControl = (typeof LIF_CONTROLS)[number]

export interface LifConfig {
  id: string
  current: number
  range: [number, number]
  tau: number
  r: number
  vrest: number
  vth: number
  vreset: number
  refractory: number
  duration: number
  input: 'constant' | 'step'
  noise: number
  fi: boolean
  controls: LifControl[]
  alt: string
}

export interface LifState {
  current: number
  tau: number
  vth: number
  noise: number
}

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

export function normalizeLif(raw: Record<string, unknown>): {
  cfg: LifConfig
  errors: string[]
} {
  const errors: string[] = []
  const n = (
    key: string,
    def: number,
    min: number,
    max: number,
    what: string,
  ) => {
    const v = raw[key] ?? def
    if (!isNum(v) || v < min || v > max) {
      errors.push(`${key} must be ${what} from ${min} to ${max}`)
      return def
    }
    return v
  }
  const range = (raw.range ?? [0, 4]) as unknown
  let rng: [number, number] = [0, 4]
  if (
    !Array.isArray(range) ||
    range.length !== 2 ||
    !range.every(isNum) ||
    range[0] >= range[1] ||
    range[0] < -10 ||
    range[1] > 20
  )
    errors.push('range must be [min, max] current in nA, within -10..20')
  else rng = [range[0], range[1]]
  const current = n('current', 2, rng[0], rng[1], 'a current (nA) inside range')
  const tau = n('tau', 10, 1, 100, 'a time constant (ms)')
  const r = n('r', 10, 1, 100, 'a resistance (MΩ)')
  const vrest = n('vrest', -70, -90, -40, 'a resting potential (mV)')
  const vth = n('vth', -55, -80, -20, 'a threshold (mV)')
  const vreset = n('vreset', -75, -100, -40, 'a reset potential (mV)')
  const refractory = n('refractory', 2, 0, 20, 'a refractory time (ms)')
  const duration = n('duration', 200, 20, 1000, 'a duration (ms)')
  const noise = n('noise', 0, 0, 10, 'a noise level (mV)')
  if (vth <= vrest) errors.push('vth must be above vrest')
  if (vreset >= vth) errors.push('vreset must be below vth')
  const input = raw.input ?? 'constant'
  if (input !== 'constant' && input !== 'step')
    errors.push('input must be constant or step')
  let controls: LifControl[] = ['current']
  if (raw.controls !== undefined) {
    controls = []
    if (!Array.isArray(raw.controls))
      errors.push(`controls must be a list of ${LIF_CONTROLS.join(', ')}`)
    else
      for (const c of raw.controls)
        if (LIF_CONTROLS.includes(c as LifControl))
          controls.push(c as LifControl)
        else errors.push(`unknown control '${String(c)}'`)
  }
  return {
    cfg: {
      id: String(raw.id ?? ''),
      current,
      range: rng,
      tau,
      r,
      vrest,
      vth,
      vreset,
      refractory,
      duration,
      input: input === 'step' ? 'step' : 'constant',
      noise,
      fi: raw.fi === true,
      controls,
      alt: typeof raw.alt === 'string' ? raw.alt : '',
    },
    errors,
  }
}

export const initialLif = (cfg: LifConfig): LifState => ({
  current: cfg.current,
  tau: cfg.tau,
  vth: cfg.vth,
  noise: cfg.noise,
})

/** Input current at time t (ms): a step is on for the middle half. */
export function inputAt(cfg: LifConfig, i: number, t: number): number {
  if (cfg.input === 'constant') return i
  return t >= 0.25 * cfg.duration && t < 0.75 * cfg.duration ? i : 0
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

export interface LifRun {
  /** Membrane potential every 0.5 ms. */
  v: number[]
  spikes: number[]
  rate: number
  /** Where V settles without spikes (mV), for the sub-threshold readout. */
  vinf: number
}

export function simulate(cfg: LifConfig, st: LifState): LifRun {
  const r = rng(1234567)
  const steps = Math.round(cfg.duration / DT)
  const every = Math.round(0.5 / DT)
  let v = cfg.vrest
  let refr = 0
  const out: number[] = []
  const spikes: number[] = []
  for (let k = 0; k <= steps; k++) {
    const t = k * DT
    if (k % every === 0) out.push(v)
    if (refr > 0) {
      refr -= DT
      continue
    }
    const i = inputAt(cfg, st.current, t)
    v += (DT / st.tau) * (-(v - cfg.vrest) + cfg.r * i)
    if (st.noise)
      v +=
        st.noise *
        Math.sqrt(DT / st.tau) *
        Math.sqrt(2) *
        (Math.sqrt(-2 * Math.log(Math.max(r(), 1e-12))) *
          Math.cos(2 * Math.PI * r()))
    if (v >= st.vth) {
      spikes.push(Math.round(t * 100) / 100)
      v = cfg.vreset
      refr = cfg.refractory
    }
  }
  const window = cfg.input === 'step' ? cfg.duration / 2 : cfg.duration
  return {
    v: out,
    spikes,
    rate: Math.round((spikes.length / window) * 1000 * 10) / 10,
    vinf: Math.round((cfg.vrest + cfg.r * st.current) * 10) / 10,
  }
}

/** Smallest current that ever reaches threshold (nA). */
export const rheobase = (cfg: LifConfig, st: LifState) =>
  (st.vth - cfg.vrest) / cfg.r

/** Noise-free firing rate (Hz) for a constant current. */
export function rateAt(cfg: LifConfig, st: LifState, i: number): number {
  const drive = cfg.r * i + cfg.vrest
  if (drive <= st.vth) return 0
  const t =
    cfg.refractory + st.tau * Math.log((drive - cfg.vreset) / (drive - st.vth))
  return 1000 / t
}

const r1 = (n: number) => Math.round(n * 10) / 10

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export interface LifLabels {
  time: string
  volt: string
  current: string
  rate: string
}

/** V(t) with threshold and rest lines, spikes, and the input below. */
export function renderLifSvg(
  cfg: LifConfig,
  st: LifState,
  run: LifRun,
  labels: LifLabels,
): string {
  const top = 30
  const lo = Math.min(cfg.vreset, cfg.vrest) - 5
  const plotH = H - 54
  const x = (t: number) => PAD + ((W - PAD - 10) * t) / cfg.duration
  const y = (v: number) => 8 + (plotH * (top - v)) / (top - lo)
  const parts: string[] = []
  let grid = ''
  let ticks = ''
  const tstep = cfg.duration > 400 ? 100 : cfg.duration > 100 ? 50 : 10
  for (let t = 0; t <= cfg.duration + 1e-9; t += tstep) {
    grid += `M${r1(x(t))} 8V${r1(y(lo))}`
    ticks += `<text x="${r1(x(t))}" y="${H - 4}">${t}</text>`
  }
  for (const v of [0, -50, cfg.vrest].filter(
    (v, i, a) => v > lo && a.indexOf(v) === i,
  ))
    ticks += `<text x="${PAD - 4}" y="${r1(y(v)) + 4}" class="is-end">${v}</text>`
  parts.push(`<path class="lx-plot__grid" d="${grid}"/>`)
  parts.push(
    `<g class="lx-plot__ticks">${ticks}` +
      `<text x="${W - 10}" y="${H - 18}" class="is-end">${escXml(labels.time)}</text>` +
      `<text x="${PAD + 4}" y="18" class="is-start">${escXml(labels.volt)}</text></g>`,
  )
  parts.push(
    `<path class="lx-lif__th" d="M${PAD} ${r1(y(st.vth))}H${W - 10}"/>` +
      `<text class="lx-lif__thl" x="${W - 12}" y="${r1(y(st.vth)) - 4}">V_th</text>` +
      `<path class="lx-lif__rest" d="M${PAD} ${r1(y(cfg.vrest))}H${W - 10}"/>`,
  )
  let d = ''
  run.v.forEach((v, k) => {
    d += `${k ? 'L' : 'M'}${r1(x(k * 0.5))} ${r1(y(Math.max(lo, Math.min(top, v))))}`
  })
  // Playback reveals the trace through this clip; static pages see it all.
  const clip = `lx-lif-clip-${escXml(cfg.id)}`
  parts.push(
    `<clipPath id="${clip}"><rect class="lx-lif__clip" x="0" y="0" width="${W}" height="${H}"/></clipPath>`,
    `<g clip-path="url(#${clip})">`,
  )
  parts.push(`<path class="lx-lif__v" d="${d}"/>`)
  let s = ''
  for (const t of run.spikes)
    s += `M${r1(x(t))} ${r1(y(st.vth))}V${r1(y(top - 2))}`
  if (s) parts.push(`<path class="lx-lif__spike" d="${s}"/>`)
  parts.push('</g>')
  parts.push(`<path class="lx-lif__cursor" d="M${PAD} 8V${r1(y(lo))}"/>`)
  // Input current strip under the trace.
  const iy0 = H - 26
  const imax = Math.max(Math.abs(cfg.range[0]), Math.abs(cfg.range[1]), 1e-6)
  const iy = (i: number) => iy0 - (12 * i) / imax
  let id = ''
  for (let k = 0; k <= 200; k++) {
    const t = (cfg.duration * k) / 200
    id += `${k ? 'L' : 'M'}${r1(x(t))} ${r1(iy(inputAt(cfg, st.current, t)))}`
  }
  parts.push(
    `<path class="lx-lif__in" d="${id}"/><text class="lx-lif__inl" x="${PAD - 4}" y="${iy0}">I</text>`,
  )
  return `<svg class="lx-lif__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escXml(cfg.alt)}">${parts.join('')}</svg>`
}

/** x of a time (ms) in the membrane plot, for the playback cursor. */
export const lifX = (cfg: LifConfig, t: number) =>
  PAD + ((W - PAD - 10) * t) / cfg.duration

/**
 * A neuron drawing (dendrites, soma, axon, terminals) that flashes on each
 * spike during playback; `.lx-lif__ap` is the impulse running the axon.
 */
export function renderCellSvg(): string {
  return (
    `<svg class="lx-lif__cell" viewBox="0 0 220 64" aria-hidden="true">` +
    `<path class="lx-lif__dend" d="M44 32L14 10M44 32L8 30M44 32L16 54M26 18L18 4M24 44L10 46"/>` +
    `<path class="lx-lif__axon" d="M56 32H186M186 32L206 16M186 32L210 32M186 32L206 48"/>` +
    `<circle class="lx-lif__soma" cx="44" cy="32" r="13"/>` +
    `<circle class="lx-lif__ap" cx="57" cy="32" r="4.5"/>` +
    `</svg>`
  )
}

/** Firing rate against input current, with the current point marked. */
export function renderFiSvg(
  cfg: LifConfig,
  st: LifState,
  labels: LifLabels,
): string {
  const h = 150
  const w = 320
  const [i0, i1] = cfg.range
  const fmax = Math.max(
    10,
    rateAt(cfg, { ...st, tau: Math.min(st.tau, cfg.tau) }, i1) * 1.1,
  )
  const x = (i: number) => PAD + ((w - PAD - 10) * (i - i0)) / (i1 - i0)
  const y = (f: number) => h - 22 - ((h - 34) * f) / fmax
  let d = ''
  for (let k = 0; k <= 200; k++) {
    const i = i0 + ((i1 - i0) * k) / 200
    d += `${k ? 'L' : 'M'}${r1(x(i))} ${r1(y(Math.min(fmax, rateAt(cfg, st, i))))}`
  }
  const f = rateAt(cfg, st, st.current)
  const th = rheobase(cfg, st)
  return (
    `<svg class="lx-lif__svg lx-lif__fi" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escXml(labels.rate)}">` +
    `<path class="lx-plot__axis" d="M${PAD} ${h - 22}H${w - 10}M${PAD} 8V${h - 22}"/>` +
    `<g class="lx-plot__ticks"><text x="${PAD}" y="${h - 8}">${i0}</text><text x="${w - 10}" y="${h - 8}">${i1}</text>` +
    `<text x="${(PAD + w) / 2}" y="${h - 8}">${escXml(labels.current)}</text>` +
    `<text x="${PAD + 4}" y="18" class="is-start">${escXml(labels.rate)}</text>` +
    `<text x="${PAD - 4}" y="${r1(y(fmax)) + 10}" class="is-end">${Math.round(fmax)}</text></g>` +
    (th > i0 && th < i1
      ? `<path class="lx-lif__rest" d="M${r1(x(th))} 8V${h - 22}"/>`
      : '') +
    `<path class="lx-lif__curve" d="${d}"/>` +
    `<circle class="lx-lif__dot" cx="${r1(x(st.current))}" cy="${r1(y(Math.min(fmax, f)))}" r="5"/>` +
    `</svg>`
  )
}
