/**
 * `brainmap` widget model (Learning v2 P6-07): a schematic brain atlas with
 * three views and named regions, so a lesson names regions instead of
 * drawing polygons. Pure; used at build time for the no-JS SVG and by the
 * validator tests. Geometry is schematic, in a 400 × 280 viewBox.
 */

export const VIEWS = ['lateral', 'medial', 'eeg1020'] as const
export type View = (typeof VIEWS)[number]

type Pt = [number, number]

interface Area {
  kind: 'area'
  pts: Pt[]
  /** Base areas draw faintly under everything even when not listed. */
  base?: boolean
}
interface Site {
  kind: 'site'
  at: Pt
}
type Shape = Area | Site

const area = (pts: Pt[], base = false): Area => ({ kind: 'area', pts, base })

// Lateral view of the left hemisphere, front of the brain on the left.
const LATERAL: Record<string, Area> = {
  brainstem: area(
    [
      [232, 200],
      [262, 200],
      [275, 212],
      [272, 240],
      [262, 272],
      [242, 272],
      [236, 240],
    ],
    true,
  ),
  cerebellum: area(
    [
      [285, 196],
      [315, 182],
      [335, 170],
      [348, 166],
      [362, 175],
      [365, 198],
      [352, 220],
      [325, 232],
      [295, 228],
      [275, 212],
    ],
    true,
  ),
  frontal: area(
    [
      [118, 150],
      [95, 163],
      [62, 166],
      [38, 154],
      [31, 132],
      [38, 100],
      [62, 66],
      [105, 40],
      [160, 28],
      [205, 27],
      [197, 60],
      [188, 90],
      [178, 118],
      [170, 140],
    ],
    true,
  ),
  parietal: area(
    [
      [205, 27],
      [250, 32],
      [290, 44],
      [315, 58],
      [306, 92],
      [298, 125],
      [275, 120],
      [230, 128],
      [170, 140],
      [178, 118],
      [188, 90],
      [197, 60],
    ],
    true,
  ),
  occipital: area(
    [
      [315, 58],
      [340, 78],
      [358, 102],
      [368, 128],
      [362, 152],
      [348, 166],
      [335, 170],
      [310, 150],
      [298, 125],
      [306, 92],
    ],
    true,
  ),
  temporal: area(
    [
      [118, 150],
      [170, 140],
      [230, 128],
      [275, 120],
      [298, 125],
      [310, 150],
      [335, 170],
      [315, 182],
      [285, 196],
      [245, 206],
      [205, 208],
      [168, 200],
      [138, 186],
      [120, 170],
      [112, 158],
    ],
    true,
  ),
  prefrontal: area([
    [31, 132],
    [38, 100],
    [62, 66],
    [105, 40],
    [140, 31],
    [128, 70],
    [118, 108],
    [110, 140],
    [95, 163],
    [62, 166],
    [38, 154],
  ]),
  motor: area([
    [184, 29],
    [205, 27],
    [197, 60],
    [188, 90],
    [178, 118],
    [170, 140],
    [154, 143],
    [162, 118],
    [172, 88],
    [180, 58],
  ]),
  somatosensory: area([
    [205, 27],
    [226, 29],
    [217, 60],
    [208, 90],
    [198, 118],
    [190, 136],
    [170, 140],
    [178, 118],
    [188, 90],
    [197, 60],
  ]),
  broca: area([
    [116, 146],
    [122, 126],
    [146, 120],
    [160, 136],
    [150, 146],
  ]),
  a1: area([
    [190, 140],
    [228, 130],
    [238, 146],
    [200, 154],
  ]),
  wernicke: area([
    [248, 128],
    [275, 120],
    [298, 125],
    [302, 146],
    [276, 152],
    [250, 148],
  ]),
  ppc: area([
    [246, 36],
    [290, 44],
    [312, 60],
    [304, 92],
    [272, 102],
    [244, 80],
  ]),
  v1: area([
    [350, 94],
    [366, 124],
    [364, 150],
    [348, 160],
    [338, 128],
  ]),
  it: area([
    [160, 186],
    [205, 194],
    [250, 191],
    [285, 182],
    [290, 194],
    [245, 206],
    [205, 208],
    [168, 200],
  ]),
}

// Medial view of the right hemisphere, front on the left, cut at the midline.
const MEDIAL: Record<string, Area> = {
  temporal: area(
    [
      [128, 140],
      [165, 156],
      [205, 166],
      [252, 168],
      [300, 164],
      [318, 180],
      [292, 192],
      [250, 198],
      [205, 196],
      [165, 188],
      [138, 175],
      [120, 160],
    ],
    true,
  ),
  frontal: area(
    [
      [40, 165],
      [30, 138],
      [36, 104],
      [56, 72],
      [95, 45],
      [145, 30],
      [205, 27],
      [200, 72],
      [140, 86],
      [118, 120],
      [128, 140],
      [120, 160],
      [80, 170],
    ],
    true,
  ),
  parietal: area(
    [
      [205, 27],
      [260, 34],
      [305, 55],
      [300, 85],
      [298, 108],
      [262, 78],
      [200, 72],
    ],
    true,
  ),
  occipital: area(
    [
      [305, 55],
      [340, 76],
      [360, 100],
      [368, 130],
      [362, 160],
      [342, 176],
      [318, 180],
      [300, 164],
      [298, 140],
      [298, 108],
      [300, 85],
    ],
    true,
  ),
  cerebellum: area(
    [
      [276, 200],
      [300, 186],
      [335, 182],
      [360, 192],
      [362, 214],
      [345, 236],
      [310, 242],
      [282, 228],
    ],
    true,
  ),
  brainstem: area(
    [
      [228, 148],
      [258, 148],
      [270, 190],
      [268, 230],
      [258, 272],
      [240, 272],
      [236, 230],
      [226, 190],
    ],
    true,
  ),
  prefrontal: area([
    [45, 162],
    [32, 140],
    [34, 110],
    [52, 76],
    [90, 46],
    [120, 36],
    [112, 80],
    [104, 120],
    [110, 160],
    [72, 168],
  ]),
  cingulate: area([
    [118, 120],
    [140, 86],
    [200, 72],
    [262, 78],
    [298, 108],
    [287, 124],
    [280, 112],
    [250, 95],
    [200, 90],
    [150, 100],
    [130, 122],
  ]),
  'corpus-callosum': area([
    [130, 122],
    [150, 100],
    [200, 90],
    [250, 95],
    [280, 112],
    [287, 124],
    [272, 128],
    [246, 111],
    [200, 106],
    [158, 114],
    [142, 130],
  ]),
  thalamus: area([
    [196, 124],
    [220, 117],
    [245, 123],
    [243, 141],
    [219, 148],
    [197, 140],
  ]),
  hypothalamus: area([
    [178, 148],
    [197, 142],
    [214, 151],
    [205, 166],
    [185, 165],
  ]),
  amygdala: area([
    [186, 170],
    [204, 168],
    [212, 182],
    [194, 188],
  ]),
  hippocampus: area([
    [272, 170],
    [300, 166],
    [314, 178],
    [292, 188],
    [272, 184],
  ]),
  v1: area([
    [305, 130],
    [330, 117],
    [368, 125],
    [366, 140],
    [330, 140],
  ]),
  reticular: area([
    [240, 165],
    [251, 165],
    [257, 230],
    [250, 262],
    [245, 262],
    [242, 230],
  ]),
}

// Top view of the head for the international 10–20 system, nose up, left
// hemisphere on the left. Odd numbers are on the left, even on the right.
export const HEAD = { cx: 200, cy: 148, r: 115 }
const R = 100
const polar = (deg: number, k: number): Pt => {
  const a = (deg * Math.PI) / 180
  return [
    Math.round((HEAD.cx + Math.sin(a) * R * k) * 10) / 10,
    Math.round((HEAD.cy - Math.cos(a) * R * k) * 10) / 10,
  ]
}
const site = (deg: number, k: number): Site => ({
  kind: 'site',
  at: polar(deg, k),
})
const EEG: Record<string, Site> = {
  Fp1: site(342, 1),
  Fp2: site(18, 1),
  F7: site(306, 1),
  F3: site(320, 0.62),
  Fz: site(0, 0.5),
  F4: site(40, 0.62),
  F8: site(54, 1),
  T7: site(270, 1),
  C3: site(270, 0.5),
  Cz: site(0, 0),
  C4: site(90, 0.5),
  T8: site(90, 1),
  P7: site(234, 1),
  P3: site(220, 0.62),
  Pz: site(180, 0.5),
  P4: site(140, 0.62),
  P8: site(126, 1),
  O1: site(198, 1),
  O2: site(162, 1),
  A1: { kind: 'site', at: [72, HEAD.cy] },
  A2: { kind: 'site', at: [328, HEAD.cy] },
}
/** Old 10–20 names for the same sites. */
export const EEG_ALIAS: Record<string, string> = {
  T3: 'T7',
  T4: 'T8',
  T5: 'P7',
  T6: 'P8',
}

const ATLAS: Record<View, Record<string, Shape>> = {
  lateral: LATERAL,
  medial: MEDIAL,
  eeg1020: EEG,
}

/** Region ids a view knows (aliases included). */
export function atlasIds(view: View): string[] {
  const ids = Object.keys(ATLAS[view])
  return view === 'eeg1020' ? [...ids, ...Object.keys(EEG_ALIAS)] : ids
}

/** Every 10–20 site but the ear references, when a lesson lists none. */
const EEG_DEFAULT = Object.keys(EEG).filter((k) => k !== 'A1' && k !== 'A2')

export interface BrainRegion {
  id: string
  label: string
  note: string
}
export interface BrainArrow {
  from: string
  to: string
  label: string
}
export interface BrainQuestion {
  prompt: string
  answer: string[]
}
export interface BrainmapConfig {
  id: string
  view: View
  mode: 'explore' | 'quiz'
  regions: BrainRegion[]
  arrows: BrainArrow[]
  questions: BrainQuestion[]
  alt: string
}

const canon = (view: View, id: string) =>
  view === 'eeg1020' ? (EEG_ALIAS[id] ?? id) : id

/** Read a raw YAML config; errors say what the author must fix. */
export function normalizeBrainmap(raw: Record<string, unknown>): {
  cfg: BrainmapConfig
  errors: string[]
} {
  const errors: string[] = []
  const view = (raw.view ?? 'lateral') as View
  if (!VIEWS.includes(view))
    errors.push(`view must be one of ${VIEWS.join(', ')}`)
  const v: View = VIEWS.includes(view) ? view : 'lateral'
  const known = new Set(atlasIds(v))
  const mode = raw.mode === 'quiz' ? 'quiz' : 'explore'
  if (raw.mode !== undefined && raw.mode !== 'quiz' && raw.mode !== 'explore')
    errors.push('mode must be explore or quiz')

  const regions: BrainRegion[] = []
  const list =
    raw.regions === undefined && v === 'eeg1020' ? EEG_DEFAULT : raw.regions
  if (!Array.isArray(list) || !list.length)
    errors.push('regions must be a list of region ids or { id, label, note }')
  else
    for (const r of list) {
      const o = (typeof r === 'string' ? { id: r } : (r ?? {})) as Record<
        string,
        unknown
      >
      const rid = String(o.id ?? '')
      if (!known.has(rid)) {
        errors.push(
          `unknown region '${rid}' for view ${v} (known: ${atlasIds(v).join(', ')})`,
        )
        continue
      }
      const id = canon(v, rid)
      if (regions.some((x) => x.id === id)) {
        errors.push(`region '${rid}' is listed twice`)
        continue
      }
      regions.push({
        id,
        label: String(o.label ?? (v === 'eeg1020' ? rid : '')),
        note: String(o.note ?? ''),
      })
    }
  const listed = new Set(regions.map((r) => r.id))

  const arrows: BrainArrow[] = []
  for (const a of Array.isArray(raw.arrows) ? raw.arrows : []) {
    const o = (a ?? {}) as Record<string, unknown>
    const from = canon(v, String(o.from ?? ''))
    const to = canon(v, String(o.to ?? ''))
    if (!known.has(from) || !known.has(to) || from === to) {
      errors.push('each arrow needs from and to: two different region ids')
      continue
    }
    arrows.push({ from, to, label: String(o.label ?? '') })
  }
  if (raw.arrows !== undefined && !Array.isArray(raw.arrows))
    errors.push('arrows must be a list of { from, to, label }')

  const questions: BrainQuestion[] = []
  for (const q of Array.isArray(raw.questions) ? raw.questions : []) {
    const o = (q ?? {}) as Record<string, unknown>
    const answer = (Array.isArray(o.answer) ? o.answer : [o.answer])
      .filter((x) => x !== undefined && x !== null)
      .map((x) => canon(v, String(x)))
    if (!o.prompt || !answer.length || !answer.every((x) => listed.has(x))) {
      errors.push(
        'each question needs a prompt and an answer that names a listed region',
      )
      continue
    }
    questions.push({ prompt: String(o.prompt), answer })
  }
  if (mode === 'quiz' && !questions.length)
    errors.push('quiz mode needs questions: [{ prompt, answer }]')
  if (v !== 'eeg1020')
    for (const r of regions)
      if (!r.label) errors.push(`region '${r.id}' needs a label`)

  return {
    cfg: {
      id: String(raw.id ?? ''),
      view: v,
      mode,
      regions,
      arrows,
      questions,
      alt: typeof raw.alt === 'string' ? raw.alt : '',
    },
    errors,
  }
}

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const r1 = (n: number) => Math.round(n * 10) / 10

/** Area centroid (shoelace), so a label sits inside a convex-ish region. */
export function centre(view: View, id: string): Pt {
  const s = ATLAS[view][canon(view, id)]
  if (!s) return [HEAD.cx, HEAD.cy]
  if (s.kind === 'site') return s.at
  const p = s.pts
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const c = p[j][0] * p[i][1] - p[i][0] * p[j][1]
    a += c
    cx += (p[j][0] + p[i][0]) * c
    cy += (p[j][1] + p[i][1]) * c
  }
  if (Math.abs(a) < 1e-6) return p[0]
  return [r1(cx / (3 * a)), r1(cy / (3 * a))]
}

const points = (pts: Pt[]) => pts.map((p) => p.join(',')).join(' ')

/** Colour slot (1–6) for the n-th listed region. */
export const slot = (i: number) => (i % 6) + 1

function outline(view: View): string {
  if (view === 'eeg1020') {
    const { cx, cy, r } = HEAD
    return (
      `<g class="lx-bm__head">` +
      `<path d="M${cx - 13} ${cy - r + 2}L${cx} ${cy - r - 16}L${cx + 13} ${cy - r + 2}"/>` +
      `<ellipse cx="${cx - r - 6}" cy="${cy}" rx="9" ry="22"/>` +
      `<ellipse cx="${cx + r + 6}" cy="${cy}" rx="9" ry="22"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${r}"/>` +
      `<path class="lx-bm__mid" d="M${cx} ${cy - R}V${cy + R}M${cx - R} ${cy}H${cx + R}"/>` +
      `<circle class="lx-bm__mid" cx="${cx}" cy="${cy}" r="${R}"/>` +
      `</g>` +
      // Lobe letters under the sites, so the names read as places.
      `<g class="lx-bm__lobe" aria-hidden="true">` +
      `<text x="${cx}" y="${cy - 68}">F</text><text x="${cx - 52}" y="${cy + 4}">C</text>` +
      `<text x="${cx}" y="${cy + 70}">P</text><text x="${cx}" y="${cy + 108}">O</text>` +
      `<text x="${cx - 88}" y="${cy + 30}">T</text><text x="${cx + 88}" y="${cy + 30}">T</text></g>`
    )
  }
  const shapes = ATLAS[view] as Record<string, Area>
  return (
    `<g class="lx-bm__base" aria-hidden="true">` +
    Object.values(shapes)
      .filter((s) => s.base)
      .map((s) => `<polygon points="${points(s.pts)}"/>`)
      .join('') +
    `</g>`
  )
}

/**
 * The atlas figure. Listed regions are focusable groups with a `data-region`
 * id; in quiz mode their labels start hidden (`.lx-bm__lbl`).
 */
export function renderBrainmapSvg(cfg: BrainmapConfig): string {
  const view = cfg.view
  const parts: string[] = [outline(view)]
  // Large areas first, so small areas stay on top and clickable.
  const size = (id: string) => {
    const s = ATLAS[view][id]
    if (s.kind === 'site') return 0
    let a = 0
    const p = s.pts
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      a += p[j][0] * p[i][1] - p[i][0] * p[j][1]
    return Math.abs(a)
  }
  const order = cfg.regions
    .map((r, i) => ({ r, i }))
    .sort((a, b) => size(b.r.id) - size(a.r.id))
  for (const { r, i } of order) {
    const s = ATLAS[view][r.id]
    const name = r.label || r.id
    const [lx, ly] = centre(view, r.id)
    const shape =
      s.kind === 'site'
        ? `<circle cx="${s.at[0]}" cy="${s.at[1]}" r="13"/>`
        : `<polygon points="${points(s.pts)}"/>`
    const lbl =
      s.kind === 'site'
        ? `<text class="lx-bm__site" x="${lx}" y="${ly + 4}">${escXml(r.id)}</text>`
        : `<text class="lx-bm__lbl" x="${lx}" y="${ly + 4}">${escXml(name)}</text>`
    parts.push(
      `<g class="lx-bm__r lx-bm__r--${slot(i)}" data-region="${escXml(r.id)}"><title>${escXml(
        cfg.mode === 'quiz' && s.kind !== 'site' ? '' : name,
      )}</title>${shape}${lbl}</g>`,
    )
  }
  if (cfg.arrows.length) {
    parts.push(
      `<defs><marker id="lx-bm-arrow-${escXml(cfg.id)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>`,
    )
    for (const a of cfg.arrows) {
      const [x1, y1] = centre(view, a.from)
      const [x2, y2] = centre(view, a.to)
      // Bend each arrow away from the straight line so two streams that
      // leave one place stay apart.
      const mx = (x1 + x2) / 2
      const my = (y1 + y2) / 2
      const dx = x2 - x1
      const dy = y2 - y1
      const len = Math.hypot(dx, dy) || 1
      const bend = 0.18 * len
      const qx = r1(mx - (dy / len) * bend)
      const qy = r1(my + (dx / len) * bend)
      // Stop short of the centres so the labels stay readable.
      const sx = r1(x1 + (qx - x1) * 0.14)
      const sy = r1(y1 + (qy - y1) * 0.14)
      const ex = r1(x2 + (qx - x2) * 0.14)
      const ey = r1(y2 + (qy - y2) * 0.14)
      const tx = r1(0.25 * sx + 0.5 * qx + 0.25 * ex)
      const ty = r1(0.25 * sy + 0.5 * qy + 0.25 * ey)
      parts.push(
        `<g class="lx-bm__arrow"><path d="M${sx} ${sy}Q${qx} ${qy} ${ex} ${ey}" marker-end="url(#lx-bm-arrow-${escXml(cfg.id)})"/>` +
          (a.label
            ? `<text x="${tx}" y="${ty - 6}">${escXml(a.label)}</text>`
            : '') +
          `</g>`,
      )
    }
  }
  return `<svg class="lx-bm__svg lx-bm__svg--${view}" viewBox="0 0 400 280" role="img" aria-label="${escXml(cfg.alt)}">${parts.join('')}</svg>`
}
