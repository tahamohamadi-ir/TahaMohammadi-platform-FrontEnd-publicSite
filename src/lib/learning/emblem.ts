/**
 * Course emblems: small deterministic SVG plates drawn from the course's own
 * subject (Learning plan §3.7). Used when a course has no CMS cover image.
 * Colours come from CSS (classes below), so both themes work.
 */

type Subject =
  | 'algebra'
  | 'network'
  | 'neuro'
  | 'calculus'
  | 'statistics'
  | 'language'
  | 'education'
  | 'general'

const publishedSubjects: Record<string, Subject> = {
  education: 'education',
  calculus: 'calculus',
  'elementary-linear-algebra': 'algebra',
  'statistics-and-probability': 'statistics',
  'english-language': 'language',
  'cognitive-neuroscience': 'neuro',
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed: number): () => number {
  let a = seed || 1
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function subjectOf(text: string): Subject {
  const s = text.toLowerCase()
  if (/linear.algebra|جبر خطی/.test(s)) return 'algebra'
  if (/calculus|حسابان|انتگرال/.test(s)) return 'calculus'
  if (/statistics|probability|آمار|احتمال/.test(s)) return 'statistics'
  if (/ielts|english|grammar|آیلتس|انگلیسی/.test(s)) return 'language'
  if (/neuro|brain|cogni|اعصاب|شناخت|مغز/.test(s)) return 'neuro'
  if (/agent|swarm|multi.agent|game theory|چندعامل/.test(s)) return 'network'
  return 'general'
}

const W = 480
const H = 300
const f = (n: number) => n.toFixed(1)

function arrow(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cls: string,
): string {
  const dx = x1 - x0,
    dy = y1 - y0,
    len = Math.hypot(dx, dy) || 1
  const ux = dx / len,
    uy = dy / len,
    hl = 11,
    hw = 6
  const tx = x1 - ux * hl,
    ty = y1 - uy * hl
  return (
    `<line class="${cls}" x1="${f(x0)}" y1="${f(y0)}" x2="${f(tx)}" y2="${f(ty)}"/>` +
    `<polygon class="${cls}-head" points="${f(x1)},${f(y1)} ${f(tx - uy * hw)},${f(ty + ux * hw)} ${f(tx + uy * hw)},${f(ty - ux * hw)}"/>`
  )
}

function algebra(r: () => number): string {
  // A sheared, rotated grid: the image of the plane under one 2x2 matrix.
  const a = 1,
    b = 0.35 + r() * 0.3,
    c = -0.25 + r() * 0.2,
    d = 1
  const ox = W * 0.42,
    oy = H * 0.62,
    u = 34
  const map = (x: number, y: number): [number, number] => [
    ox + (a * x + b * y) * u,
    oy - (c * x + d * y) * u,
  ]
  let s = ''
  for (let i = -9; i <= 9; i++) {
    const [x0, y0] = map(i, -8),
      [x1, y1] = map(i, 8)
    const [x2, y2] = map(-9, i),
      [x3, y3] = map(9, i)
    s += `<line class="em-grid" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/>`
    s += `<line class="em-grid" x1="${f(x2)}" y1="${f(y2)}" x2="${f(x3)}" y2="${f(y3)}"/>`
  }
  for (let i = -4; i <= 4; i++)
    for (let j = -3; j <= 4; j++) {
      const [x, y] = map(i * 2 + j, j)
      if (x > 8 && x < W - 8 && y > 8 && y < H - 8)
        s += `<circle class="em-dot" cx="${f(x)}" cy="${f(y)}" r="2.4"/>`
    }
  const [ux, uy] = map(2, 1),
    [vx, vy] = map(-1, 2),
    [wx, wy] = map(3, 4)
  s += `<polygon class="em-area" points="${f(ox)},${f(oy)} ${f(ux)},${f(uy)} ${f(wx)},${f(wy)} ${f(vx)},${f(vy)}"/>`
  s +=
    arrow(ox, oy, ux, uy, 'em-base') +
    arrow(ox, oy, vx, vy, 'em-base') +
    arrow(ox, oy, wx, wy, 'em-acc')
  return s
}

function network(r: () => number): string {
  const nodes: [number, number][] = []
  for (let i = 0; i < 16; i++)
    nodes.push([40 + r() * (W - 80), 36 + r() * (H - 72)])
  let s = ''
  nodes.forEach(([x, y], i) => {
    const near = nodes
      .map((n, j) => [j, Math.hypot(n[0] - x, n[1] - y)] as const)
      .filter(([j]) => j !== i)
      .sort((p, q) => p[1] - q[1])
      .slice(0, 2)
    for (const [j] of near)
      if (j > i)
        s += `<line class="em-grid em-strong" x1="${f(x)}" y1="${f(y)}" x2="${f(nodes[j][0])}" y2="${f(nodes[j][1])}"/>`
  })
  nodes.forEach(
    ([x, y], i) =>
      (s += `<circle class="${i < 3 ? 'em-acc-dot' : 'em-node'}" cx="${f(x)}" cy="${f(y)}" r="${i < 3 ? 6 : 4.5}"/>`),
  )
  return s
}

function neuro(r: () => number): string {
  let s = ''
  for (let row = 0; row < 7; row++) {
    const y = 40 + row * 36
    s += `<line class="em-grid" x1="24" y1="${y}" x2="${W - 24}" y2="${y}"/>`
    let x = 30 + r() * 40
    while (x < W - 30) {
      const hot = row === 3
      s += `<line class="${hot ? 'em-acc' : 'em-base'}" x1="${f(x)}" y1="${y}" x2="${f(x)}" y2="${y - 18}"/>`
      x += 18 + r() * (hot ? 30 : 70)
    }
  }
  return s
}

function frame(): string {
  return `<path class="em-grid" fill="none" d="M75 73V224H415M75 120H415M75 173H415M160 73V224M245 73V224M330 73V224"/>`
}

function calculus(): string {
  // y = x² in SVG coordinates; the straight segment is tangent at x=240.
  const y = (x: number) => 215 - (x - 90) ** 2 / 800
  const curve = Array.from({ length: 141 }, (_, i) => {
    const x = 90 + 2 * i
    return `L${x} ${f(y(x))}`
  })
  const interval = curve.slice(20, 101).join('')
  return (
    frame() +
    `<path class="em-area" d="M130 224${interval}L290 224Z"/><path class="em-acc" fill="none" d="M90 215${curve.slice(1).join('')}"/><path class="em-base" d="M125 230L395 128.75"/><circle class="em-acc-dot" cx="240" cy="${f(y(240))}" r="6"/>`
  )
}

function statistics(): string {
  return (
    frame() +
    [18, 37, 76, 129, 111, 58, 24]
      .map(
        (h, i) =>
          `<rect class="${i === 3 ? 'em-acc-dot' : 'em-bar'}" x="${94 + i * 42}" y="${224 - h}" width="40" height="${h}"/>`,
      )
      .join('')
  )
}

function language(): string {
  return (
    '<path class="em-base" fill="none" d="M83 68H335V155H168L130 188V155H83Z"/>' +
    '<path class="em-acc" fill="none" d="M265 170H401V214H365V237L336 214H265Z"/>' +
    '<path class="em-base" d="M111 100H251M111 125H290"/>' +
    '<circle class="em-acc-dot" cx="305" cy="192" r="4"/><circle class="em-acc-dot" cx="333" cy="192" r="4"/><circle class="em-acc-dot" cx="361" cy="192" r="4"/>'
  )
}

function book(): string {
  return (
    '<path class="em-base" fill="none" d="M240 98Q171 56 94 79V210Q171 185 240 227Q309 185 386 210V79Q309 56 240 98V227"/>' +
    '<path class="em-acc" fill="none" d="M121 110Q169 103 211 125M121 140Q164 131 207 151M269 125Q311 103 359 110M269 153Q316 131 359 140"/>'
  )
}

function education(): string {
  return (
    '<path class="em-grid" fill="none" d="M30 150H450M240 33V267"/>' +
    `<g transform="translate(22 16) scale(.43)">${book()}</g>` +
    `<g transform="translate(250 16) scale(.43)">${calculus()}</g>` +
    `<g transform="translate(22 151) scale(.43)">${statistics()}</g>` +
    `<g transform="translate(250 151) scale(.43)">${language()}</g>`
  )
}

/** The emblem SVG for a course. Empty labels mark decorative illustrations. */
export function courseEmblem(
  slug: string,
  subjectText: string,
  label: string,
): string {
  const r = rng(hash(slug))
  const subject = Object.hasOwn(publishedSubjects, slug)
    ? publishedSubjects[slug]
    : subjectOf(`${slug} ${subjectText}`)
  const visuals: Record<Subject, () => string> = {
    algebra: () => algebra(r),
    network: () => network(r),
    neuro: () => neuro(r),
    calculus,
    statistics,
    language,
    education,
    general: book,
  }
  const esc = label
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
  const a11y = label ? `role="img" aria-label="${esc}"` : 'aria-hidden="true"'
  return `<svg class="em" data-subject="${subject}" viewBox="0 0 ${W} ${H}" ${a11y} preserveAspectRatio="xMidYMid slice">${visuals[subject]()}</svg>`
}
