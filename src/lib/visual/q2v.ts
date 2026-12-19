/**
 * "Question to view": the hero panel that turns a question into a checked
 * query and a hand-drawn SVG view. Pure functions only (no DOM), so the build
 * can print the finished first view and the browser script can redraw it.
 * All data here is deterministic and illustrative, never a measurement.
 */

export type ViewKind = 'bars' | 'band' | 'gaps' | 'eeg' | 'arm'
export const VIEW_KINDS: readonly ViewKind[] = [
  'bars',
  'band',
  'gaps',
  'eeg',
  'arm',
]

export interface QuestionView {
  tab: string
  question: string
  sql: string
  kind: ViewKind
  /** Question is written in Arabic script (detected from the text). */
  rtl?: boolean
  unit?: string
  /** Optional direct link to the matching published project case study. */
  url?: string
  urlLabel?: string
}

/** Every word the panel prints, so all of it can be edited in the CMS. */
export interface PanelLabels {
  checked: string
  note: string
  reachable: string
  blocked: string
  outOfReach: string
  live: string
  noData: string
  flagged: string
}

export interface Point {
  v: number | null
  flag: boolean
  lo?: number
  hi?: number
}
export interface Series {
  labels: string[] | null
  points: Point[]
  min: number
  max: number
}

export const W = 560
export const H = 250
export const PAD = { l: 34, r: 14, t: 16, b: 26 }
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deterministic illustrative series for a chart kind. */
export function seriesFor(kind: ViewKind): Series {
  if (kind === 'bars') {
    return {
      labels: DAYS,
      points: [6.8, 5.9, 7.2, 6.1, 4.6, 7.4, 6.9].map((v, i) => ({
        v,
        flag: i === 4,
      })),
      min: 0,
      max: 8,
    }
  }
  const rnd = mulberry32(kind === 'band' ? 11 : 29)
  const points: Point[] = []
  for (let i = 0; i < 28; i++) {
    const base = 58 + Math.sin(i / 3.2) * 14 + (rnd() - 0.5) * 8
    if (kind === 'band') {
      const drop = i === 17 || i === 18
      points.push({
        v: drop ? base - 34 : base,
        lo: base - 13,
        hi: base + 13,
        flag: drop,
      })
    } else {
      const gap = (i >= 9 && i <= 11) || i === 21
      points.push({ v: gap ? null : base, flag: gap })
    }
  }
  return { labels: null, points, min: 0, max: 100 }
}

export const sx = (i: number, n: number): number =>
  PAD.l + (i * (W - PAD.l - PAD.r)) / (n - 1)
export const sy = (v: number, s: Series): number =>
  H - PAD.b - ((v - s.min) / (s.max - s.min)) * (H - PAD.t - PAD.b)

/* ---------- EEG ---------- */
export const EEG_CHANNELS = ['Fp1', 'Fp2', 'C3', 'C4']
const EEG_N = 150
const eegY = (channel: number): number => PAD.t + 26 + channel * 50

/** One EEG channel as an SVG path at time `t` seconds. Illustrative waveform. */
export function eegPath(channel: number, t: number): string {
  let d = ''
  for (let i = 0; i < EEG_N; i++) {
    const x = PAD.l + 10 + (i * (W - PAD.l - PAD.r - 10)) / (EEG_N - 1)
    const u = i / 9 + t * 7
    const burst = 0.55 + 0.45 * Math.sin(u * 0.11 + channel * 1.7)
    const y =
      eegY(channel) +
      (Math.sin(u * 1.9 + channel) * 9 * burst +
        Math.sin(u * 0.53 + channel * 2.3) * 5 +
        Math.sin(u * 4.7 + channel * 0.9) * 2.5 +
        Math.sin(i * 12.9898 + channel * 78.233 + Math.floor(t * 30)) * 2.2)
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }
  return d
}

/* ---------- Robot arm ---------- */
export const ARM = {
  bx: 200,
  by: 218,
  l1: 118,
  l2: 104,
  ox: 318,
  oy: 150,
  or: 26,
}

function segmentHitsObstacle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): boolean {
  const dx = x2 - x1
  const dy = y2 - y1
  const t = Math.max(
    0,
    Math.min(
      1,
      ((ARM.ox - x1) * dx + (ARM.oy - y1) * dy) / (dx * dx + dy * dy),
    ),
  )
  return Math.hypot(x1 + t * dx - ARM.ox, y1 + t * dy - ARM.oy) < ARM.or + 5
}

export interface ArmSolution {
  ex: number
  ey: number
  px: number
  py: number
  t1: number
  t2: number
  far: boolean
  blocked: boolean
}

/** Two-link inverse kinematics with an obstacle check (elbow up, then down). */
export function solveArm(tx: number, ty: number): ArmSolution {
  const dx = tx - ARM.bx
  const dy = ty - ARM.by
  const dist = Math.hypot(dx, dy)
  const far = dist > ARM.l1 + ARM.l2 - 1
  const r = Math.max(
    Math.abs(ARM.l1 - ARM.l2) + 4,
    Math.min(ARM.l1 + ARM.l2 - 1, dist),
  )
  const a = Math.atan2(dy, dx)
  const px = ARM.bx + Math.cos(a) * r
  const py = ARM.by + Math.sin(a) * r
  const inner = Math.acos(
    (ARM.l1 * ARM.l1 + r * r - ARM.l2 * ARM.l2) / (2 * ARM.l1 * r),
  )
  let best: (Omit<ArmSolution, 'far' | 'blocked'> & { hit: boolean }) | null =
    null
  for (const sign of [-1, 1]) {
    const s1 = a + sign * inner
    const ex = ARM.bx + Math.cos(s1) * ARM.l1
    const ey = ARM.by + Math.sin(s1) * ARM.l1
    const hit =
      segmentHitsObstacle(ARM.bx, ARM.by, ex, ey) ||
      segmentHitsObstacle(ex, ey, px, py)
    const candidate = {
      ex,
      ey,
      px,
      py,
      hit,
      t1: Math.round((-s1 * 180) / Math.PI),
      t2: Math.round(((Math.atan2(py - ey, px - ex) - s1) * -180) / Math.PI),
    }
    if (!hit) {
      best = candidate
      break
    }
    best = best ?? candidate
  }
  const { hit, ...rest } = best as NonNullable<typeof best>
  return { ...rest, far, blocked: hit }
}

/* ---------- Markup ---------- */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Escapes, then wraps SQL keywords. The query text comes from the CMS. */
export function paintSql(text: string): string {
  return escapeHtml(text).replace(
    /\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|AVG|plan)\b/g,
    '<b>$1</b>',
  )
}

/** Grid and tick labels (shown while the question types). */
export function axesMarkup(kind: ViewKind): string {
  if (kind === 'eeg') {
    return EEG_CHANNELS.map(
      (name, c) =>
        `<line class="c-grid" x1="${PAD.l + 10}" x2="${W - PAD.r}" y1="${eegY(c)}" y2="${eegY(c)}"/><text class="c-tick" x="${PAD.l + 2}" y="${eegY(c) + 4}" text-anchor="end">${name}</text>`,
    ).join('')
  }
  if (kind === 'arm') {
    return `<line class="r-floor" x1="20" x2="${W - 20}" y1="${ARM.by + 14}" y2="${ARM.by + 14}"/><circle class="r-reach" cx="${ARM.bx}" cy="${ARM.by}" r="${ARM.l1 + ARM.l2}"/>`
  }
  const s = seriesFor(kind)
  const n = s.points.length
  let out = ''
  for (let g = 0; g <= 4; g++) {
    const v = s.min + ((s.max - s.min) * g) / 4
    const y = sy(v, s)
    out += `<line class="c-grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="c-tick" x="${PAD.l - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${Math.round(v)}</text>`
  }
  if (kind === 'bars' && s.labels) {
    const bw = (W - PAD.l - PAD.r) / n
    s.labels.forEach((label, i) => {
      out += `<text class="c-tick" x="${(PAD.l + i * bw + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${label}</text>`
    })
  } else {
    for (let i = 0; i < n; i += 7) {
      out += `<text class="c-tick" x="${sx(i, n).toFixed(1)}" y="${H - 8}" text-anchor="middle">d${i + 1}</text>`
    }
  }
  return out
}

/** The data marks of a view (bars, lines, bands, arm). */
export function marksMarkup(kind: ViewKind): string {
  if (kind === 'eeg') {
    return EEG_CHANNELS.map(
      (_, c) => `<path class="c-eeg" d="${eegPath(c, 0)}"/>`,
    ).join('')
  }
  if (kind === 'arm') {
    const k = solveArm(390, 80)
    return (
      `<circle class="r-obst" cx="${ARM.ox}" cy="${ARM.oy}" r="${ARM.or}"/>` +
      `<rect class="r-base" x="${ARM.bx - 20}" y="${ARM.by}" width="40" height="14" rx="3"/>` +
      `<polyline class="r-link" points="${ARM.bx},${ARM.by} ${k.ex.toFixed(1)},${k.ey.toFixed(1)} ${k.px.toFixed(1)},${k.py.toFixed(1)}"/>` +
      `<circle class="r-joint" cx="${ARM.bx}" cy="${ARM.by}" r="6"/><circle class="r-joint r-elbow" cx="${k.ex.toFixed(1)}" cy="${k.ey.toFixed(1)}" r="5"/>` +
      `<circle class="r-target" cx="390" cy="80" r="11"/><circle class="r-target-dot" cx="390" cy="80" r="3"/>`
    )
  }
  const s = seriesFor(kind)
  const n = s.points.length
  let out = ''
  if (kind === 'bars') {
    const bw = (W - PAD.l - PAD.r) / n
    s.points.forEach((p, i) => {
      const y = sy(p.v ?? 0, s)
      out += `<rect class="c-bar${p.flag ? ' c-flag' : ''}" style="--i:${i}" x="${(PAD.l + i * bw + bw * 0.22).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.56).toFixed(1)}" height="${(H - PAD.b - y).toFixed(1)}" rx="3"/>`
    })
    return out
  }
  if (kind === 'band') {
    const top = s.points.map(
      (p, i) => `${sx(i, n).toFixed(1)},${sy(p.hi ?? 0, s).toFixed(1)}`,
    )
    const bottom = s.points
      .map((p, i) => `${sx(i, n).toFixed(1)},${sy(p.lo ?? 0, s).toFixed(1)}`)
      .reverse()
    out += `<polygon class="c-band" points="${top.concat(bottom).join(' ')}"/>`
  }
  s.points.forEach((p, i) => {
    if (p.flag && p.v === null) {
      out += `<rect class="c-gap" x="${(sx(i, n) - 9.5).toFixed(1)}" y="${PAD.t}" width="19" height="${H - PAD.t - PAD.b}"/>`
    }
  })
  let d = ''
  let pen = false
  s.points.forEach((p, i) => {
    if (p.v === null) {
      pen = false
      return
    }
    d += `${pen ? 'L' : 'M'}${sx(i, n).toFixed(1)} ${sy(p.v, s).toFixed(1)} `
    pen = true
  })
  out += `<path class="c-line" pathLength="1" d="${d.trim()}"/>`
  s.points.forEach((p, i) => {
    if (p.flag && p.v !== null) {
      out += `<circle class="c-flag" cx="${sx(i, n).toFixed(1)}" cy="${sy(p.v, s).toFixed(1)}" r="4.5"/>`
    }
  })
  return (
    out +
    `<line class="c-cross" y1="${PAD.t}" y2="${H - PAD.b}" visibility="hidden"/><circle class="c-dot" r="4" visibility="hidden"/>`
  )
}

function safeLinkUrl(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  return /^https?:\/\//i.test(trimmed) ? trimmed : ''
}

/** Finished markup of the panel with view `index` showing. Printed at build time. */
export function panelMarkup(
  views: QuestionView[],
  labels: PanelLabels,
  index = 0,
): string {
  const v = views[index]
  if (!v) return ''
  const tabs = views
    .map(
      (x, i) =>
        `<button class="q2v__tab" role="tab" type="button" aria-selected="${i === index}">${escapeHtml(x.tab)}</button>`,
    )
    .join('')
  const linkHref = safeLinkUrl(v.url)
  const linkText =
    v.urlLabel?.trim() || (v.rtl ? 'مشاهده پروژه' : 'Inspect project')
  const projectLink = linkHref
    ? `<a class="q2v__project-link" href="${escapeHtml(linkHref)}">${escapeHtml(linkText)} <span class="pg-arrow" aria-hidden="true">→</span></a>`
    : `<a class="q2v__project-link" hidden></a>`
  return (
    `<div class="q2v__tabs" role="tablist">${tabs}</div>` +
    `<div class="q2v__ask"><p class="q2v__question" dir="${v.rtl ? 'rtl' : 'ltr'}">${escapeHtml(v.question)}</p><p class="q2v__sql">${paintSql(v.sql)}</p></div>` +
    `<div class="q2v__chart"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeHtml(v.question)}">${axesMarkup(v.kind)}${marksMarkup(v.kind)}</svg></div>` +
    `<div class="q2v__foot"><span><span class="q2v__check">✓</span> ${escapeHtml(labels.checked)}</span><span class="q2v__readout"></span>${projectLink}<span>${escapeHtml(labels.note)}</span></div>`
  )
}

/** Keep only well-formed views from CMS data (unknown kinds are dropped). */
export function cleanViews(raw: unknown): QuestionView[] {
  if (!Array.isArray(raw)) return []
  const views: QuestionView[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const kind = row.kind as ViewKind
    if (!VIEW_KINDS.includes(kind)) continue
    if (
      typeof row.tab !== 'string' ||
      typeof row.question !== 'string' ||
      typeof row.sql !== 'string'
    )
      continue
    const url = safeLinkUrl(row.url)
    const urlLabel = typeof row.urlLabel === 'string' ? row.urlLabel.trim() : ''
    views.push({
      tab: row.tab,
      question: row.question,
      sql: row.sql,
      kind,
      rtl: /[\u0600-\u06FF]/.test(row.question),
      unit: kind === 'bars' ? ' h' : '',
      ...(url ? { url } : {}),
      ...(urlLabel ? { urlLabel } : {}),
    })
  }
  return views
}
