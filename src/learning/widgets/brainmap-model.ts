/**
 * `brainmap` widget model (Learning v2 P6-07): a schematic brain atlas with
 * three views and named regions, so a lesson names regions instead of
 * drawing polygons. Pure; used at build time for the no-JS SVG and by the
 * validator tests. Geometry is schematic, in a 400 × 280 viewBox.
 */

export const VIEWS = [
  'lateral',
  'medial',
  'eeg1020',
  'eye',
  'ear',
  'pathway',
  'deep',
] as const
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
/**
 * A drawn part of the eye, ear and visual pathway views: any SVG path, an
 * anchor for arrows, an optional label spot with a leader line, a draw
 * order and how far it moves in the exploded view. Every part is drawn,
 * faintly when the lesson does not list it, so the organ stays whole.
 */
interface Part {
  kind: 'part'
  d: string
  at: Pt
  z: number
  lab?: Pt
  ex?: Pt
  /** Decoration drawn inside the part's group (the cochlea's spiral). */
  deco?: string
  /** Deep view: the part's own colour and a surface texture clipped to it. */
  tone?: string
  tex?: string
}
type Shape = Area | Site | Part

const f1 = (n: number) => Math.round(n * 10) / 10
const pol = (cx: number, cy: number, r: number, deg: number): Pt => [
  f1(cx + r * Math.cos((deg * Math.PI) / 180)),
  f1(cy + r * Math.sin((deg * Math.PI) / 180)),
]
/** Annular sector between radii r1 < r2 from angle a0 to a1 (degrees). */
const band = (
  cx: number,
  cy: number,
  r1: number,
  r2: number,
  a0: number,
  a1: number,
) => {
  const [x0, y0] = pol(cx, cy, r2, a0)
  const [x1, y1] = pol(cx, cy, r2, a1)
  const [x2, y2] = pol(cx, cy, r1, a1)
  const [x3, y3] = pol(cx, cy, r1, a0)
  const large = a1 - a0 > 180 ? 1 : 0
  return `M${x0} ${y0}A${r2} ${r2} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r1} ${r1} 0 ${large} 0 ${x3} ${y3}Z`
}
const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
/** A ring (fill-rule evenodd). */
const ring = (cx: number, cy: number, r1: number, r2: number) =>
  oval(cx, cy, r2, r2) + oval(cx, cy, r1, r1)
const poly = (pts: Pt[]) => `M${pts.map((p) => p.join(' ')).join('L')}Z`
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [400 - x, y])
const part = (
  d: string,
  at: Pt,
  z: number,
  extra: Partial<Omit<Part, 'kind' | 'd' | 'at' | 'z'>> = {},
): Part => ({ kind: 'part', d, at, z, ...extra })

// Horizontal section of the right eye, light from the left, optic nerve
// leaving at the back.
const EC: Pt = [205, 140]
const EYE: Record<string, Part> = {
  vitreous: part(
    `M${pol(...EC, 79, -128).join(' ')}A79 79 0 1 1 ${pol(...EC, 79, 128).join(' ')}Q186 140 ${pol(...EC, 79, -128).join(' ')}Z`,
    [232, 140],
    0,
  ),
  retina: part(band(...EC, 79, 86, -135, 135), pol(...EC, 82, -40), 1, {
    lab: [352, 52],
    ex: [14, 0],
  }),
  choroid: part(band(...EC, 86, 92, -140, 140), pol(...EC, 89, -62), 2, {
    lab: [262, 18],
    ex: [26, 0],
  }),
  sclera: part(band(...EC, 92, 100, -150, 150), pol(...EC, 96, 62), 3, {
    lab: [300, 266],
    ex: [38, 0],
  }),
  'optic-nerve': part(
    poly([
      [278, 150],
      [330, 147],
      [330, 173],
      [274, 170],
    ]),
    [318, 160],
    4,
    { lab: [330, 200], ex: [38, 0] },
  ),
  fovea: part(oval(286, 140, 4, 8), [286, 140], 5, {
    lab: [356, 116],
    ex: [14, 0],
  }),
  cornea: part(
    'M118.4 90Q60 140 118.4 190L122 184Q70 140 122 96Z',
    [94, 120],
    3,
    { lab: [62, 56], ex: [-40, 0] },
  ),
  aqueous: part('M122 96Q70 140 122 184L128 184L128 96Z', [112, 160], 1, {
    lab: [56, 222],
    ex: [-30, 0],
  }),
  ciliary: part(
    poly([
      [128, 84],
      [146, 82],
      [152, 102],
      [140, 108],
    ]) +
      poly([
        [128, 196],
        [146, 198],
        [152, 178],
        [140, 172],
      ]),
    [145, 186],
    4,
    { lab: [122, 262], ex: [-10, 0] },
  ),
  iris: part('M128 94H138V125H128Z M128 155H138V186H128Z', [133, 108], 5, {
    lab: [126, 22],
    ex: [-24, 0],
  }),
  pupil: part('M128 125H138V155H128Z', [133, 140], 5, {
    lab: [40, 140],
    ex: [-24, 0],
  }),
  lens: part(oval(156, 140, 15, 34), [156, 140], 6, {
    lab: [196, 266],
    ex: [-10, 0],
  }),
}

// Section of the right ear: outer ear on the left, inner ear on the right.
const spiral = (() => {
  let d = ''
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 4.6 * Math.PI
    const r = 30 * Math.exp(-0.2 * (a / Math.PI) * 1.6)
    const [x, y] = pol(300, 176, r, (a * 180) / Math.PI - 90)
    d += `${i ? 'L' : 'M'}${x} ${y}`
  }
  return d
})()
const EAR: Record<string, Part> = {
  'middle-ear': part(
    poly([
      [176, 96],
      [244, 96],
      [248, 178],
      [176, 178],
    ]),
    [212, 160],
    0,
    { lab: [190, 200] },
  ),
  pinna: part(
    'M64 66C22 76 18 150 40 192C50 212 72 216 80 200C68 186 62 162 66 150L72 150C68 120 72 96 86 88C82 74 74 64 64 66Z',
    [48, 140],
    1,
    { lab: [46, 240], ex: [-30, 0] },
  ),
  canal: part(
    'M68 132C100 128 140 122 170 122L170 150C140 150 100 154 68 156Z',
    [120, 140],
    2,
    { lab: [114, 102], ex: [-18, 0] },
  ),
  eardrum: part(
    'M164 116Q180 138 170 162L176 162Q186 138 170 116Z',
    [173, 139],
    3,
    {
      lab: [146, 62],
      ex: [-6, 0],
    },
  ),
  malleus: part(
    poly([
      [176, 140],
      [180, 112],
      [188, 100],
      [198, 102],
      [194, 116],
      [184, 136],
    ]),
    [187, 116],
    4,
    { lab: [172, 36], ex: [-2, -14] },
  ),
  incus: part(
    poly([
      [198, 102],
      [214, 98],
      [222, 108],
      [214, 128],
      [207, 124],
      [208, 112],
    ]),
    [212, 108],
    4,
    { lab: [226, 44], ex: [8, -20] },
  ),
  stapes: part(
    poly([
      [214, 126],
      [238, 118],
      [240, 124],
      [218, 132],
    ]) +
      poly([
        [238, 110],
        [245, 110],
        [245, 136],
        [238, 136],
      ]),
    [236, 124],
    5,
    { lab: [270, 214], ex: [20, -8] },
  ),
  vestibule: part(oval(262, 124, 13, 17), [262, 124], 3, {
    lab: [226, 238],
    ex: [24, 0],
  }),
  canals: part(
    ring(250, 80, 15, 21) + ring(284, 72, 15, 21) + ring(304, 104, 11, 16),
    [276, 70],
    2,
    { lab: [330, 28], ex: [30, -24] },
  ),
  nerve: part(
    poly([
      [272, 128],
      [330, 122],
      [366, 118],
      [366, 140],
      [330, 142],
      [298, 146],
    ]),
    [348, 130],
    2,
    { lab: [345, 100], ex: [20, 0] },
  ),
  cochlea: part(oval(300, 176, 36, 32), [300, 176], 4, {
    lab: [330, 248],
    ex: [34, 24],
    deco: spiral,
  }),
  eustachian: part(
    poly([
      [212, 178],
      [230, 178],
      [204, 256],
      [188, 252],
    ]),
    [208, 222],
    1,
    { lab: [150, 262] },
  ),
}

// The visual pathway seen from below: eyes at the top, occipital poles at
// the bottom. Nasal fibres cross at the chiasm.
const PATH: Record<string, Part> = {
  retina: part(
    band(150, 34, 15, 20, 0, 180) + band(250, 34, 15, 20, 0, 180),
    [200, 50],
    2,
    { lab: [200, 16] },
  ),
  'optic-nerve': part(
    poly([
      [146, 52],
      [156, 52],
      [196, 92],
      [189, 98],
    ]) +
      poly(
        mirror([
          [146, 52],
          [156, 52],
          [196, 92],
          [189, 98],
        ]),
      ),
    [200, 74],
    1,
    { lab: [300, 76] },
  ),
  chiasm: part(
    poly([
      [188, 92],
      [212, 92],
      [218, 104],
      [206, 109],
      [194, 109],
      [182, 104],
    ]),
    [200, 100],
    3,
    { lab: [100, 100] },
  ),
  'optic-tract': part(
    poly([
      [182, 104],
      [194, 109],
      [166, 150],
      [155, 145],
    ]) +
      poly(
        mirror([
          [182, 104],
          [194, 109],
          [166, 150],
          [155, 145],
        ]),
      ),
    [200, 128],
    1,
    { lab: [306, 124] },
  ),
  lgn: part(oval(158, 153, 12, 8) + oval(242, 153, 12, 8), [200, 153], 3, {
    lab: [96, 152],
  }),
  colliculus: part(oval(192, 172, 6, 5) + oval(208, 172, 6, 5), [200, 172], 3, {
    lab: [200, 196],
  }),
  radiation: part(
    'M156 160C130 192 140 232 176 250L184 243C154 224 148 194 166 161Z' +
      'M244 160C270 192 260 232 224 250L216 243C246 224 252 194 234 161Z',
    [200, 210],
    1,
    { lab: [306, 210] },
  ),
  v1: part(
    poly([
      [172, 244],
      [197, 240],
      [197, 268],
      [178, 266],
    ]) +
      poly(
        mirror([
          [172, 244],
          [197, 240],
          [197, 268],
          [178, 266],
        ]),
      ),
    [200, 256],
    2,
    { lab: [110, 256] },
  ),
}
/** Fibre routes of the pathway view, for the flow animation (stage = order). */
const PATH_FLOWS: { d: string; stage: number; eye: 1 | 2 }[] = [
  { d: 'M146 52L189 97L160 148', stage: 0, eye: 1 },
  { d: 'M154 52L200 100L240 148', stage: 0, eye: 1 },
  { d: 'M254 52L211 97L240 148', stage: 0, eye: 2 },
  { d: 'M246 52L200 100L160 148', stage: 0, eye: 2 },
  { d: 'M160 158C136 192 146 228 182 247', stage: 1, eye: 1 },
  { d: 'M240 158C264 192 254 228 218 247', stage: 1, eye: 2 },
]
const PATH_DECO =
  `<ellipse cx="200" cy="165" rx="140" ry="108"/>` +
  `<circle cx="150" cy="34" r="20"/><circle cx="250" cy="34" r="20"/>` +
  `<ellipse cx="150" cy="18" rx="7" ry="3"/><ellipse cx="250" cy="18" rx="7" ry="3"/>`

// Deep view: a side view of the left hemisphere, front on the left, whose
// lobes lift away to show the structures inside. Drawn in a 400 × 280 design
// space and shrunk into the figure, so there is room around it to pull apart.
const S = (x: number, y: number): Pt => [
  f1(200 + (x - 200) * 0.74),
  f1(128 + (y - 140) * 0.74),
]
/** Map an absolute M/L/C/Q path from design space into the figure. */
const tf = (d: string) =>
  d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_m, x, y) =>
    S(+x, +y).join(' '),
  )
/** An ellipse as two cubic curves, so `tf` can map it. */
const blob = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}C${cx - rx} ${cy - ry * 1.33} ${cx + rx} ${cy - ry * 1.33} ${cx + rx} ${cy}C${cx + rx} ${cy + ry * 1.33} ${cx - rx} ${cy + ry * 1.33} ${cx - rx} ${cy}Z`
/** Seeded random numbers in [0, 1) (mulberry32): the same folds every build. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
/**
 * Gyri: evenly spaced, never-crossing lines that follow a smooth swirling
 * field (streamlines, after Jobard and Lefer), laid over a box in design
 * space. They are drawn as light tubes with dark edges over a darker base
 * (the sulci between them) and clipped to the lobe, so the surface reads as
 * folded cortex.
 */
const sulci = (
  seed: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sep = 7,
) => {
  const r = seeded(seed)
  const ph = [r(), r(), r(), r()].map((v) => v * 2 * Math.PI)
  const ang = (x: number, y: number) =>
    Math.PI *
    (Math.sin(x / 23 + ph[0]) * Math.cos(y / 19 + ph[1]) +
      0.6 * Math.sin((x - y) / 31 + ph[2]) +
      0.4 * Math.cos((x + y) / 17 + ph[3]))
  const grid = new Map<string, Pt[]>()
  const cellOf = (x: number, y: number) =>
    `${Math.floor(x / sep)},${Math.floor(y / sep)}`
  const near = (x: number, y: number, dmin: number) => {
    const cx = Math.floor(x / sep)
    const cy = Math.floor(y / sep)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const [px, py] of grid.get(`${cx + i},${cy + j}`) ?? [])
          if (Math.hypot(px - x, py - y) < dmin) return true
    return false
  }
  const step = 6
  const lines: Pt[][] = []
  for (let gy = y0; gy < y1; gy += sep)
    for (let gx = x0; gx < x1; gx += sep) {
      const sx = gx + (r() - 0.5) * sep * 0.6
      const sy = gy + (r() - 0.5) * sep * 0.6
      if (near(sx, sy, sep)) continue
      const trace = (dir: number) => {
        const out: Pt[] = []
        let x = sx
        let y = sy
        for (let k = 0; k < 40; k++) {
          const a = ang(x, y)
          x += dir * Math.cos(a) * step
          y += dir * Math.sin(a) * step
          if (x < x0 || x > x1 || y < y0 || y > y1 || near(x, y, sep * 0.6))
            break
          out.push([x, y])
        }
        return out
      }
      const line: Pt[] = [...trace(-1).reverse(), [sx, sy], ...trace(1)]
      if (line.length < 3) continue
      for (const p of line) {
        const c = cellOf(p[0], p[1])
        grid.set(c, [...(grid.get(c) ?? []), p])
      }
      lines.push(line)
    }
  return lines
}
/**
 * Polylines from design space as a compact path: whole pixels in the figure,
 * each line one absolute move and then short relative steps.
 */
const encode = (lines: Pt[][]) =>
  lines
    .map((line) => {
      const pts = line.map(([x, y]) => S(x, y).map(Math.round))
      return (
        `M${pts[0][0]} ${pts[0][1]}` +
        pts
          .slice(1)
          .map(([x, y], i) => `l${x - pts[i][0]} ${y - pts[i][1]}`)
          .join('')
      )
    })
    .join('')
/** Parallel folds, for the cerebellum's folia and the fibre bundles. */
const folds = (
  x0: number,
  x1: number,
  y0: number,
  step: number,
  n: number,
  bow: number,
) => {
  let d = ''
  for (let k = 0; k < n; k++) {
    const y = y0 + k * step
    const m = (x0 + x1) / 2
    d += `M${x0} ${y + bow * 0.4}C${f1(m - (x1 - x0) / 4)} ${y - bow} ${f1(m + (x1 - x0) / 4)} ${y - bow} ${x1} ${y + bow * 0.4}`
  }
  return d
}
/** A deep-view part: shape and anchor in design space, label in the figure. */
const deep = (
  d: string,
  at: Pt,
  z: number,
  tone: string,
  extra: { lab?: Pt; ex?: Pt; deco?: string; tex?: string | Pt[][] } = {},
): Part =>
  part(tf(d), S(...at), z, {
    ...extra,
    tone,
    deco: extra.deco && tf(extra.deco),
    tex:
      typeof extra.tex === 'string'
        ? tf(extra.tex)
        : extra.tex && encode(extra.tex),
  })
const DEEP: Record<string, Part> = {
  cerebellum: deep(
    'M262 190C270 168 330 160 362 172C382 182 378 212 352 224C320 238 274 226 262 190Z',
    [322, 196],
    0,
    'coral',
    {
      ex: [44, 24],
      lab: [318, 236],
      tex: folds(258, 382, 166, 5.2, 14, 7),
    },
  ),
  medulla: deep(
    'M238 200C246 203 258 203 264 200L258 262C254 266 248 266 244 262Z',
    [251, 236],
    1,
    'lilac',
    { lab: [212, 250], tex: 'M247 206L246 262M255 206L254 262' },
  ),
  pons: deep(blob(250, 186, 22, 18), [250, 186], 2, 'sky', {
    lab: [282, 226],
    tex: folds(226, 274, 175, 6, 4, 3),
  }),
  midbrain: deep(
    'M228 140C240 135 258 135 266 141L268 168C256 173 238 173 230 168Z',
    [248, 156],
    1,
    'teal',
    { lab: [296, 158], tex: 'M234 152C244 149 254 149 264 152' },
  ),
  'corpus-callosum': deep(
    'M128 118C130 78 260 66 302 104C306 110 302 118 294 118C268 92 176 90 150 116C146 128 132 130 128 118Z',
    [215, 84],
    2,
    'cream',
    {
      lab: [276, 96],
      tex: 'M136 116C140 86 254 76 296 108M142 118C148 92 250 82 292 110M133 110C136 82 256 70 300 104',
    },
  ),
  thalamus: deep(blob(225, 127, 22, 13), [225, 127], 3, 'indigo', {
    lab: [306, 120],
    tex: 'M210 120C220 116 232 116 242 122M206 130C218 126 234 127 246 133',
  }),
  hippocampus: deep(
    'M214 164C232 150 266 140 296 140C303 142 303 150 296 153C268 153 240 161 222 176Z',
    [276, 146],
    4,
    'purple',
    {
      lab: [306, 140],
      tex: 'M232 156L238 166M246 150L251 160M260 146L264 156M274 143L277 153M288 141L290 151',
    },
  ),
  hypothalamus: deep(blob(192, 148, 12, 8), [192, 148], 3, 'orange', {
    lab: [124, 124],
  }),
  pituitary: deep(blob(183, 170, 7, 6), [183, 170], 3, 'gold', {
    lab: [132, 156],
    deco: 'M189 155L186 164',
  }),
  amygdala: deep(blob(207, 166, 8, 7), [207, 166], 5, 'red', {
    lab: [128, 140],
  }),
  frontal: deep(
    'M30 120C30 60 110 22 205 22C200 55 190 92 175 128C150 135 128 142 112 150C100 172 60 178 42 160C32 150 30 135 30 120Z',
    [100, 88],
    10,
    'blue',
    { ex: [-46, -30], tex: sulci(11, 22, 14, 212, 182) },
  ),
  parietal: deep(
    'M205 22C250 22 292 28 318 38C312 70 304 100 300 122C260 120 215 124 175 128C190 92 200 55 205 22Z',
    [250, 70],
    10,
    'amber',
    { ex: [10, -36], tex: sulci(23, 168, 14, 324, 134) },
  ),
  occipital: deep(
    'M318 38C350 55 372 90 372 125C374 150 360 170 330 172C318 155 306 138 300 122C304 100 312 70 318 38Z',
    [340, 112],
    10,
    'green',
    { ex: [62, -4], tex: sulci(37, 294, 30, 380, 178) },
  ),
  temporal: deep(
    'M112 150C128 142 150 135 175 128C215 124 260 120 300 122C306 138 318 155 330 172C300 190 250 205 200 200C160 196 128 185 112 165C108 158 108 153 112 150Z',
    [210, 162],
    11,
    'violet',
    { ex: [-74, 50], tex: sulci(53, 104, 116, 334, 208) },
  ),
}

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
  eye: EYE,
  ear: EAR,
  pathway: PATH,
  deep: DEEP,
}
const PART_VIEWS: View[] = ['eye', 'ear', 'pathway', 'deep']
/** Views the exploded view works on. */
export const EXPLODE_VIEWS: View[] = ['lateral', 'medial', 'eye', 'ear', 'deep']

/** Sub-areas move with their lobe in the exploded view. */
const LOBE_OF: Record<string, string> = {
  prefrontal: 'frontal',
  motor: 'frontal',
  broca: 'frontal',
  somatosensory: 'parietal',
  ppc: 'parietal',
  a1: 'temporal',
  wernicke: 'temporal',
  it: 'temporal',
  v1: 'occipital',
  amygdala: 'temporal',
  hippocampus: 'temporal',
  reticular: 'brainstem',
}

/** How far a region moves when the figure is pulled apart. */
export function explodeOffset(view: View, id: string): Pt {
  const s = ATLAS[view][id]
  if (!s || !EXPLODE_VIEWS.includes(view)) return [0, 0]
  if (s.kind === 'part') return s.ex ?? [0, 0]
  const lobe = LOBE_OF[id] ?? id
  if (!ATLAS[view][lobe] || !(ATLAS[view][lobe] as Area).base) return [0, 0]
  const [x, y] = centre(view, lobe)
  return [f1((x - 200) * 0.22), f1((y - 140) * 0.22)]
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
  /** A button pulls the parts apart (lateral, medial, eye, ear). */
  explode: boolean
  /** Signals travel along the arrows (and the pathway view's fibres). */
  flow: boolean
  /** The 10–20 measuring lines (eeg1020). */
  measure: boolean
  /** deep: a button opens the 3D model of the lobes. */
  model3d: boolean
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
  for (const k of ['explode', 'flow', 'measure', 'model3d'])
    if (raw[k] !== undefined && typeof raw[k] !== 'boolean')
      errors.push(`${k} must be true or false`)
  if (raw.explode === true && !EXPLODE_VIEWS.includes(v))
    errors.push(`explode works in the ${EXPLODE_VIEWS.join(', ')} views`)
  if (raw.measure === true && v !== 'eeg1020')
    errors.push('measure works in the eeg1020 view')
  if (raw.model3d === true && v !== 'deep')
    errors.push('model3d works in the deep view')

  return {
    cfg: {
      id: String(raw.id ?? ''),
      view: v,
      mode,
      regions,
      arrows,
      questions,
      explode: raw.explode === true && EXPLODE_VIEWS.includes(v),
      flow: raw.flow === true,
      measure: raw.measure === true && v === 'eeg1020',
      model3d: raw.model3d === true && v === 'deep',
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
  if (s.kind === 'site' || s.kind === 'part') return s.at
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
  const [nx, ny] = NUDGE[`${view}:${canon(view, id)}`] ?? [0, 0]
  return [r1(cx / (3 * a) + nx), r1(cy / (3 * a) + ny)]
}

/** Label spots moved off a thin band, so neighbours do not print over each other. */
const NUDGE: Record<string, Pt> = {
  'medial:cingulate': [0, -12],
  'medial:reticular': [-6, 30],
  'medial:thalamus': [14, 4],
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
  if (PART_VIEWS.includes(view))
    return view === 'pathway'
      ? `<g class="lx-bm__head" aria-hidden="true">${PATH_DECO}</g>`
      : ''
  const shapes = ATLAS[view] as Record<string, Area>
  return (
    `<g class="lx-bm__base" aria-hidden="true">` +
    Object.entries(shapes)
      .filter(([, s]) => s.base)
      .map(
        ([id, s]) => `<polygon points="${points(s.pts)}"${exAttr(view, id)}/>`,
      )
      .join('') +
    `</g>`
  )
}

function exAttr(view: View, id: string): string {
  const [dx, dy] = explodeOffset(view, id)
  if (!dx && !dy) return ''
  // The deep view is drawn pulled apart, so the figure shows every part
  // without JS; the button puts it together.
  const open =
    view === 'deep' ? ` style="transform:translate(${dx}px,${dy}px)"` : ''
  return ` data-ex="${dx} ${dy}"${open}`
}

/** Rough label width, so a name sits in its box without measuring text. */
const pillW = (s: string) => f1(s.length * 5.3 + 12)

/**
 * The deep view, drawn as an illustration: each part in its own colour, with
 * folds clipped to it, a soft light from the top left and a drop shadow, the
 * names in boxes, and dashed guides from each lobe back to its place. It is
 * drawn pulled apart, so the figure shows every part without JS.
 */
function renderDeepSvg(cfg: BrainmapConfig): string {
  const id = escXml(cfg.id)
  const listed = new Map(cfg.regions.map((r, i) => [r.id, i]))
  const all = Object.entries(DEEP).sort((a, b) => a[1].z - b[1].z)
  const defs =
    `<defs>` +
    `<radialGradient id="lx-bm-${id}-gloss" cx="0.32" cy="0.28" r="0.85">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0.5"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/>` +
    `<stop offset="0.75" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.28"/></radialGradient>` +
    `<filter id="lx-bm-${id}-drop" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2.5" stdDeviation="2.5" flood-opacity="0.22"/></filter>` +
    all
      .filter(([, p]) => p.tex)
      .map(
        ([k, p]) =>
          `<clipPath id="lx-bm-${id}-${k}"><path d="${p.d}"/></clipPath>` +
          (p.ex ? `<path id="lx-bm-${id}-g-${k}" d="${p.tex}"/>` : ''),
      )
      .join('') +
    `</defs>`
  const guides = all
    .filter(([, p]) => p.ex)
    .map(([, p]) => {
      const [x, y] = p.at
      const [dx, dy] = p.ex as Pt
      return `M${x} ${y}L${f1(x + dx)} ${f1(y + dy)}`
    })
    .join('')
  const out = [
    defs,
    `<path class="lx-bm__guide" aria-hidden="true" d="${guides}"/>`,
  ]
  for (const [k, p] of all) {
    const body =
      // A darker side under the part gives it thickness, like a slice.
      `<path class="lx-bm__side" d="${p.d}" transform="translate(${p.ex ? '1.5 4' : '1 2.5'})" filter="url(#lx-bm-${id}-drop)"/>` +
      `<path class="lx-bm__back" d="${p.d}"/>` +
      `<path class="lx-bm__shape" d="${p.d}"/>` +
      (p.tex
        ? `<g clip-path="url(#lx-bm-${id}-${k})">` +
          (p.ex
            ? `<use href="#lx-bm-${id}-g-${k}" class="lx-bm__gyri"/><use href="#lx-bm-${id}-g-${k}" class="lx-bm__gyri lx-bm__gyri--top"/>`
            : `<path class="lx-bm__tex" d="${p.tex}"/>`) +
          `</g>`
        : '') +
      (p.deco ? `<path class="lx-bm__deco" d="${p.deco}"/>` : '') +
      `<path class="lx-bm__gloss" d="${p.d}" fill="url(#lx-bm-${id}-gloss)"/>`
    const tone = ` data-tone="${p.tone}"`
    const i = listed.get(k)
    if (i === undefined) {
      out.push(
        `<g class="lx-bm__base" aria-hidden="true"${tone}${exAttr('deep', k)}>${body}</g>`,
      )
      continue
    }
    const r = cfg.regions[i]
    const name = r.label || r.id
    const [lx, ly] = p.lab ?? p.at
    const w = pillW(name)
    const [ax, ay] = p.at
    const lead = p.lab
      ? `<path class="lx-bm__lead" d="M${ax} ${ay}L${lx} ${ly}"/>` +
        `<path class="lx-bm__dot" d="M${f1(ax - 2.2)} ${ay}a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z"/>`
      : ''
    out.push(
      `<g class="lx-bm__r lx-bm__r--${slot(i)}" data-region="${escXml(r.id)}"${tone}${exAttr('deep', k)}>` +
        `<title>${escXml(cfg.mode === 'quiz' ? '' : name)}</title>${body}${lead}` +
        `<g class="lx-bm__lbl lx-bm__pill"><rect x="${f1(lx - w / 2)}" y="${f1(ly - 7.5)}" width="${w}" height="15" rx="7.5"/>` +
        `<text x="${lx}" y="${f1(ly + 3.5)}">${escXml(name)}</text></g></g>`,
    )
  }
  return `<svg class="lx-bm__svg lx-bm__svg--deep is-exploded${cfg.explode ? ' has-explode' : ''}" viewBox="0 0 400 280" role="img" aria-label="${escXml(cfg.alt)}">${out.join('')}</svg>`
}

/** Measuring tape of the 10–20 system: nasion to inion, ear to ear. */
function measureSvg(): string {
  const { cx, cy } = HEAD
  const L = R * 1.25
  const marks = [-L, -R, -R / 2, 0, R / 2, R, L]
  const pct = ['10%', '20%', '20%', '20%', '20%', '10%']
  let tick = ''
  let lab = ''
  marks.forEach((m, i) => {
    tick += `M${cx - 5} ${cy + m}h10M${cx + m} ${cy - 5}v10`
    if (i < 6) {
      const mid = (m + marks[i + 1]) / 2
      lab +=
        `<text class="lx-bm__pct" data-i="${i}" x="${cx + 9}" y="${f1(cy + mid + 3)}">${pct[i]}</text>` +
        `<text class="lx-bm__pct" data-i="${i + 6}" text-anchor="middle" x="${f1(cx + (i === 0 ? -L - 14 : i === 5 ? L + 14 : mid))}" y="${i === 0 || i === 5 ? cy - 26 : cy - 9}">${pct[i]}</text>`
    }
  })
  return (
    `<g class="lx-bm__measure" aria-hidden="true">` +
    `<path class="lx-bm__tape" d="M${cx} ${cy - L}V${cy + L}"/>` +
    `<path class="lx-bm__tape" d="M${cx - L} ${cy}H${cx + L}"/>` +
    `<path class="lx-bm__ticks" d="${tick}"/>` +
    `<text class="lx-bm__pt" x="${cx + 9}" y="${cy - L - 2}">Nz</text>` +
    `<text class="lx-bm__pt" x="${cx + 9}" y="${cy + L - 2}">Iz</text>` +
    lab +
    `</g>`
  )
}

/** Each arrow's place in its chain, so signals run one stage after another. */
export function arrowStages(arrows: BrainArrow[]): number[] {
  const stage = arrows.map(() => 0)
  for (let pass = 0; pass < arrows.length; pass++)
    arrows.forEach((a, i) => {
      for (const [j, b] of arrows.entries())
        if (b.to === a.from && j !== i && stage[j] + 1 > stage[i])
          stage[i] = Math.min(stage[j] + 1, arrows.length)
    })
  return stage
}

/**
 * The atlas figure. Listed regions are focusable groups with a `data-region`
 * id; in quiz mode their labels start hidden (`.lx-bm__lbl`).
 */
export function renderBrainmapSvg(cfg: BrainmapConfig): string {
  const view = cfg.view
  if (view === 'deep') return renderDeepSvg(cfg)
  const parts: string[] = [outline(view)]
  // Large areas first, so small areas stay on top and clickable.
  const size = (id: string) => {
    const s = ATLAS[view][id]
    if (s.kind !== 'area') return 0
    let a = 0
    const p = s.pts
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      a += p[j][0] * p[i][1] - p[i][0] * p[j][1]
    return Math.abs(a)
  }
  const listed = new Map(cfg.regions.map((r, i) => [r.id, i]))
  const order = PART_VIEWS.includes(view)
    ? // Parts keep the organ's own drawing order; unlisted ones draw faintly.
      Object.entries(ATLAS[view] as Record<string, Part>)
        .sort((a, b) => a[1].z - b[1].z)
        .map(([id]) => id)
    : cfg.regions.map((r) => r.id).sort((a, b) => size(b) - size(a))
  for (const id of order) {
    const s = ATLAS[view][id]
    const i = listed.get(id)
    if (i === undefined) {
      if (s.kind === 'part')
        parts.push(
          `<g class="lx-bm__base" aria-hidden="true"${exAttr(view, id)}><path class="lx-bm__shape" d="${s.d}" fill-rule="evenodd"/>${
            s.deco ? `<path class="lx-bm__deco" d="${s.deco}"/>` : ''
          }</g>`,
        )
      continue
    }
    const r = cfg.regions[i]
    const name = r.label || r.id
    const [lx, ly] = s.kind === 'part' && s.lab ? s.lab : centre(view, r.id)
    const shape =
      s.kind === 'site'
        ? `<circle cx="${s.at[0]}" cy="${s.at[1]}" r="13"/>`
        : s.kind === 'part'
          ? `<path class="lx-bm__shape" d="${s.d}" fill-rule="evenodd"/>` +
            (s.deco ? `<path class="lx-bm__deco" d="${s.deco}"/>` : '') +
            (s.lab
              ? `<path class="lx-bm__lead" d="M${s.at.join(' ')}L${lx} ${ly - 4}"/>`
              : '')
          : `<polygon points="${points(s.pts)}"/>`
    const lbl =
      s.kind === 'site'
        ? `<text class="lx-bm__site" x="${lx}" y="${ly + 4}">${escXml(r.id)}</text>`
        : `<text class="lx-bm__lbl" x="${lx}" y="${ly + 4}">${escXml(name)}</text>`
    parts.push(
      `<g class="lx-bm__r lx-bm__r--${slot(i)}" data-region="${escXml(r.id)}"${exAttr(view, r.id)}><title>${escXml(
        cfg.mode === 'quiz' && s.kind !== 'site' ? '' : name,
      )}</title>${shape}${lbl}</g>`,
    )
  }
  if (cfg.measure) parts.splice(1, 0, measureSvg())
  if (cfg.flow && view === 'pathway')
    parts.push(
      `<g class="lx-bm__flows" aria-hidden="true">` +
        PATH_FLOWS.map(
          (f) =>
            `<path class="lx-bm__route lx-bm__route--${f.eye}" d="${f.d}" data-stage="${f.stage}"/>`,
        ).join('') +
        `</g>`,
    )
  if (cfg.arrows.length) {
    parts.push(
      `<defs><marker id="lx-bm-arrow-${escXml(cfg.id)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>`,
    )
    const stages = arrowStages(cfg.arrows)
    for (const [k, a] of cfg.arrows.entries()) {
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
        `<g class="lx-bm__arrow" data-stage="${stages[k]}"><path d="M${sx} ${sy}Q${qx} ${qy} ${ex} ${ey}" marker-end="url(#lx-bm-arrow-${escXml(cfg.id)})"/>` +
          (a.label
            ? `<text x="${tx}" y="${ty - 6}">${escXml(a.label)}</text>`
            : '') +
          `</g>`,
      )
    }
  }
  return `<svg class="lx-bm__svg lx-bm__svg--${view}${cfg.explode ? ' has-explode' : ''}"${cfg.measure ? ' data-measure' : ''} viewBox="0 0 400 280" role="img" aria-label="${escXml(cfg.alt)}">${parts.join('')}</svg>`
}
