/**
 * Chapter x-ray (Learning v2 P5-04): one diagram per chapter, built at build
 * time from the lessons' `concepts` and `requires`. Lessons are boxes in
 * reading order (three per row), each lesson's concepts are pills inside its
 * box, and prerequisites inside the chapter are arrows. Prerequisites from
 * other chapters are listed separately by the page (see `outsideRequires`).
 *
 * The SVG is served as its own static file and inlined on demand, so it does
 * not count against the course page's response budget.
 */

import type { CourseLesson, GlossaryEntry } from './course-lessons'

export interface XrayConcept {
  slug: string
  label: string
  href?: string
}

export interface XrayLesson {
  slug: string
  href: string
  label: string
  title: string
  concepts: XrayConcept[]
  requires: string[]
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const COLS = 3
const BW = 200
const GX = 44
const GY = 48
const PAD = 14
const LINE = 16
const PILL = 22
const PILL_GAP = 6
const TITLE_CHARS = 28
const PILL_CHARS = 30
const MAX_TITLE_LINES = 3

/** Greedy word wrap by character count; the last line is cut with "…". */
export function wrapText(
  text: string,
  max: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (next.length <= max || !cur) cur = next
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = clip(`${lines[maxLines - 1]}…`, max)
  }
  return lines.map((l) => clip(l, max))
}

function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`
}

/**
 * The hand-written `:::xray` box in a chapter summary, if any (P5-04: it
 * takes priority over the generated diagram). Returns the box's LMD source,
 * nested boxes included, or null. As in lessons, a box that holds other
 * boxes opens with more colons (`::::xray` … `::::`).
 */
export function manualXray(summary: string | null | undefined): string | null {
  const lines = (summary ?? '').split(/\r?\n/)
  const start = lines.findIndex((l) => /^\s{0,3}:{3,}xray\b/.test(l))
  if (start < 0) return null
  const fence = lines[start].trim().match(/^:+/)![0]
  for (let i = start + 1; i < lines.length; i++)
    if (lines[i].trim() === fence) return lines.slice(start, i + 1).join('\n')
  return null
}

/** A chapter gets an x-ray when it has two lessons and at least one concept. */
export function hasXray(lessons: XrayLesson[]): boolean {
  return lessons.length >= 2 && lessons.some((l) => l.concepts.length > 0)
}

/** Prerequisite slugs that live outside this chapter, in first-use order. */
export function outsideRequires(lessons: XrayLesson[]): string[] {
  const inside = new Set(lessons.map((l) => l.slug))
  const out: string[] = []
  for (const l of lessons)
    for (const r of l.requires)
      if (!inside.has(r) && !out.includes(r)) out.push(r)
  return out
}

interface Box {
  x: number
  y: number
  h: number
  row: number
  col: number
  lines: string[]
}

const STYLE =
  '.lx-xs{font-family:inherit}' +
  '.lx-xs .e{fill:none;stroke:var(--muted,#888);stroke-width:1.4}' +
  '.lx-xs .m{fill:var(--muted,#888)}' +
  '.lx-xs .b{fill:var(--surface,#fff);stroke:var(--line,#ccc);stroke-width:1.2}' +
  '.lx-xs a:hover .b,.lx-xs a:focus-visible .b{stroke:var(--accent,#c40);stroke-width:2}' +
  '.lx-xs .n{fill:var(--accent,#c40);font-size:12px;font-family:var(--font-mono,monospace)}' +
  '.lx-xs .t{fill:var(--text,#222);font-size:13px;font-weight:600}' +
  '.lx-xs .p{fill:var(--surface-2,#f4f4f4);stroke:var(--line,#ccc)}' +
  '.lx-xs a:hover .p{stroke:var(--accent,#c40)}' +
  '.lx-xs .c{fill:var(--text,#222);font-size:12px}' +
  '.lx-xs text{text-anchor:middle}'

export function chapterXraySvg(
  lessons: XrayLesson[],
  rtl: boolean,
  label: string,
  id = 'x',
): string {
  if (!hasXray(lessons)) return ''
  const cols = Math.min(COLS, lessons.length)
  const width = PAD * 2 + cols * BW + (cols - 1) * GX
  const boxes: Box[] = lessons.map((l, i) => {
    const lines = wrapText(l.title, TITLE_CHARS, MAX_TITLE_LINES)
    const head = 12 + LINE + lines.length * LINE + 6
    const body = l.concepts.length
      ? l.concepts.length * (PILL + PILL_GAP) + 6
      : 4
    return {
      x: 0,
      y: 0,
      h: head + body,
      row: Math.floor(i / COLS),
      col: i % COLS,
      lines,
    }
  })
  const rows = Math.ceil(lessons.length / COLS)
  let y = PAD + 8
  for (let r = 0; r < rows; r++) {
    const inRow = boxes.filter((b) => b.row === r)
    const h = Math.max(...inRow.map((b) => b.h))
    for (const b of inRow) {
      const x = PAD + b.col * (BW + GX)
      b.x = rtl ? width - x - BW : x
      b.y = y
    }
    y += h + GY
  }
  const height = y - GY + PAD

  const index = new Map(lessons.map((l, i) => [l.slug, i]))
  const edges: string[] = []
  lessons.forEach((l, to) => {
    for (const r of l.requires) {
      const from = index.get(r)
      if (from === undefined || from === to) continue
      const a = boxes[from]
      const b = boxes[to]
      const headY = (box: Box) => box.y + 22
      if (a.row === b.row && Math.abs(a.col - b.col) === 1) {
        const right = b.x > a.x
        const x1 = right ? a.x + BW : a.x
        const x2 = right ? b.x - 3 : b.x + BW + 3
        edges.push(`M${x1} ${headY(a)}L${x2} ${headY(b)}`)
      } else if (a.row === b.row) {
        const x1 = a.x + BW / 2
        const x2 = b.x + BW / 2
        edges.push(
          `M${x1} ${a.y}C${x1} ${a.y - 26} ${x2} ${b.y - 26} ${x2} ${b.y - 3}`,
        )
      } else {
        const down = b.y > a.y
        const x1 = a.x + BW / 2
        const y1 = down ? a.y + a.h : a.y
        const x2 = b.x + BW / 2
        const y2 = down ? b.y - 3 : b.y + b.h + 3
        const k = (down ? 1 : -1) * GY * 0.9
        edges.push(`M${x1} ${y1}C${x1} ${y1 + k} ${x2} ${y2 - k} ${x2} ${y2}`)
      }
    }
  })

  const mid = BW / 2
  const nodes = lessons
    .map((l, i) => {
      const b = boxes[i]
      const cx = b.x + mid
      let ty = b.y + 12 + 12
      let out =
        `<a href="${esc(l.href)}" data-node="${esc(l.slug)}">` +
        `<title>${esc(`${l.label} ${l.title}`)}</title>` +
        `<rect class="b" x="${b.x}" y="${b.y}" width="${BW}" height="${b.h}" rx="10"/>` +
        `<text class="n" x="${cx}" y="${ty}">${esc(l.label)}</text>`
      for (const line of b.lines) {
        ty += LINE
        out += `<text class="t" x="${cx}" y="${ty}">${esc(line)}</text>`
      }
      out += '</a>'
      let py = ty + 12
      for (const c of l.concepts) {
        const pill =
          `<rect class="p" x="${b.x + 10}" y="${py}" width="${BW - 20}" height="${PILL}" rx="${PILL / 2}"/>` +
          `<text class="c" x="${cx}" y="${py + PILL / 2}" dy=".35em">${esc(clip(c.label, PILL_CHARS))}</text>`
        out += c.href
          ? `<a href="${esc(c.href)}"><title>${esc(c.label)}</title>${pill}</a>`
          : pill
        py += PILL + PILL_GAP
      }
      return out
    })
    .join('')

  const marker = `xa-${id.replace(/[^\w-]/g, '')}`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="lx-xs" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width:${width}px" role="img" aria-label="${esc(label)}"${rtl ? ' direction="rtl"' : ''}>` +
    `<style>${STYLE}</style>` +
    `<defs><marker id="${marker}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="m" d="M0 0L8 4L0 8z"/></marker></defs>` +
    edges
      .map((d) => `<path class="e" marker-end="url(#${marker})" d="${d}"/>`)
      .join('') +
    nodes +
    `</svg>`
  )
}

/** Readable label for a concept slug that has no glossary entry. */
export function conceptLabel(slug: string): string {
  return slug.replace(/[-_]+/g, ' ')
}

/** The x-ray input for one chapter, from the build-time course lessons. */
export function xrayLessons(
  lessons: CourseLesson[],
  chapterSlug: string,
  glossary: GlossaryEntry[],
  courseHref: string,
  number: (l: CourseLesson) => string,
): XrayLesson[] {
  const terms = new Map(glossary.map((g) => [g.slug, g.term]))
  return lessons
    .filter((l) => l.chapterSlug === chapterSlug)
    .map((l) => ({
      slug: l.slug,
      href: `${courseHref}lessons/${l.slug}/`,
      label: number(l),
      title: l.title,
      requires: l.detail?.requires ?? [],
      concepts: (l.detail?.concepts ?? []).map((c) => ({
        slug: c,
        label: terms.get(c) ?? conceptLabel(c),
        href: terms.has(c) ? `${courseHref}glossary/#${c}` : undefined,
      })),
    }))
}
