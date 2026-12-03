/**
 * Chapter map for the course home (Learning v2 P4-04): every lesson is a station
 * on a line, prerequisites inside the chapter are arcs. Built as static SVG; the
 * course-home script colours the stations from the reader's progress.
 */

export interface MapLesson {
  slug: string
  href: string
  label: string
  title: string
  requires: string[]
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

const GAP = 60
const R = 15
const PER_ROW = 8
const ROW_H = 92

export function courseMapSvg(
  lessons: MapLesson[],
  rtl: boolean,
  label: string,
): string {
  if (lessons.length < 2) return ''
  const cols = Math.min(PER_ROW, lessons.length)
  const rows = Math.ceil(lessons.length / PER_ROW)
  const width = cols * GAP
  const height = rows * ROW_H
  const pos = new Map<string, [number, number]>()
  lessons.forEach((l, i) => {
    const row = Math.floor(i / PER_ROW)
    const col = i % PER_ROW
    const x = GAP / 2 + col * GAP
    pos.set(l.slug, [rtl ? width - x : x, row * ROW_H + ROW_H - 30])
  })
  const track: string[] = []
  for (let i = 1; i < lessons.length; i++) {
    const [x1, y1] = pos.get(lessons[i - 1].slug)!
    const [x2, y2] = pos.get(lessons[i].slug)!
    track.push(
      y1 === y2
        ? `M${x1} ${y1}H${x2}`
        : `M${x1} ${y1}V${y1 + ROW_H / 2 - 12}H${x2}V${y2}`,
    )
  }
  const index = new Map(lessons.map((l, i) => [l.slug, i]))
  const arcs: string[] = []
  for (const l of lessons) {
    for (const r of l.requires) {
      const from = index.get(r)
      const to = index.get(l.slug)!
      if (from === undefined || to - from === 1) continue
      const [x1, y1] = pos.get(r)!
      const [x2, y2] = pos.get(l.slug)!
      const lift = Math.min(34, 10 + Math.abs(x2 - x1) / 8)
      arcs.push(
        `M${x1} ${y1 - R}C${x1} ${y1 - R - lift} ${x2} ${y2 - R - lift} ${x2} ${y2 - R}`,
      )
    }
  }
  const nodes = lessons
    .map((l) => {
      const [x, y] = pos.get(l.slug)!
      return (
        `<a href="${esc(l.href)}" data-node="${esc(l.slug)}" data-req="${esc(l.requires.join(' '))}">` +
        `<title>${esc(`${l.label} ${l.title}`)}</title>` +
        `<circle cx="${x}" cy="${y}" r="${R}"/>` +
        `<text x="${x}" y="${y}" dy=".35em">${esc(l.label)}</text></a>`
      )
    })
    .join('')
  return (
    `<svg class="lx-map" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" style="max-width:${width}px">` +
    `<path class="lx-map__track" d="${track.join('')}"/>` +
    (arcs.length ? `<path class="lx-map__req" d="${arcs.join('')}"/>` : '') +
    nodes +
    `</svg>`
  )
}
