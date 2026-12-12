/**
 * Roadmap overview map as a static SVG string (ROADMAP-V1 §6.2–6.3), in the
 * same spirit as the chapter map (`course-map.ts`): built at build time, every
 * node a link to its entry (`#n-{id}`) in the list below, coloured from the
 * reader's progress by the page script through `data-node` / `data-state`.
 * Colours come from CSS classes only.
 */

import {
  layoutRoadmap,
  NODE_H,
  NODE_W,
  type Layout,
  type LayoutStage,
} from './roadmap-layout'

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export interface RoadmapSvgNode {
  id: string
  label: string
  importance: string
  choice?: string | null
  requires?: string[]
  contentState?: string
}

export interface RoadmapSvgOptions {
  rtl: boolean
  /** Accessible name of the whole picture. */
  label: string
  /** "Pick one" caption of a choice group. */
  pickOne: string
  /** id of the element that describes the map (the list below). */
  describedBy?: string
  /** Stage numbers in the page's digits (default: Latin digits). */
  number?: (n: number) => string
}

const r = (n: number) => Math.round(n * 10) / 10

function edgePath(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): string {
  const x1 = a.x + a.w / 2
  const y1 = a.y + a.h
  const x2 = b.x + b.w / 2
  const y2 = b.y
  if (y2 <= y1) {
    // Same row (side by side): join the facing edges.
    const left = x1 < x2
    const sx = left ? a.x + a.w : a.x
    const ex = left ? b.x : b.x + b.w
    const my = a.y + a.h / 2
    return `M${r(sx)} ${r(my)}H${r(ex)}`
  }
  const dy = Math.max(18, (y2 - y1) / 2)
  return `M${r(x1)} ${r(y1)}C${r(x1)} ${r(y1 + dy)} ${r(x2)} ${r(y2 - dy)} ${r(x2)} ${r(y2)}`
}

export function roadmapLayout(
  stages: { id: string; title: string; nodes: RoadmapSvgNode[] }[],
  rtl: boolean,
): Layout {
  return layoutRoadmap(stages as LayoutStage[], rtl)
}

export function roadmapSvg(
  stages: { id: string; title: string; nodes: RoadmapSvgNode[] }[],
  opts: RoadmapSvgOptions,
): string {
  if (!stages.length) return ''
  const layout = roadmapLayout(stages, opts.rtl)
  const byId = new Map(layout.nodes.map((n) => [n.id, n]))
  const info = new Map<string, RoadmapSvgNode>()
  for (const s of stages) for (const n of s.nodes) info.set(n.id, n)

  const out: string[] = []
  const lastY = layout.height - 16
  out.push(
    `<line class="rm-spine" x1="${layout.spineX}" y1="${layout.stages[0]?.y ?? 0}" x2="${layout.spineX}" y2="${lastY}"/>`,
  )
  // Branches from the spine to side (optional) nodes.
  for (const n of layout.nodes) {
    if (n.side === 'spine') continue
    const my = r(n.y + n.h / 2)
    const edge = n.x < layout.spineX ? n.x + n.w : n.x
    out.push(`<path class="rm-branch" d="M${layout.spineX} ${my}H${r(edge)}"/>`)
  }
  // Prerequisites the spine order does not already show.
  const spineOrder = layout.nodes.filter((n) => n.side === 'spine')
  const prevOnSpine = new Map<string, string>()
  // Members of one choice group share the step before the group.
  const groupOf = (id: string) => {
    const meta = info.get(id)
    return meta?.importance === 'choice' ? (meta.choice ?? id) : null
  }
  spineOrder.forEach((n, i) => {
    const group = groupOf(n.id)
    for (let j = i - 1; j >= 0; j--) {
      const prev = spineOrder[j]
      if (group && groupOf(prev.id) === group) continue
      prevOnSpine.set(n.id, prev.id)
      break
    }
  })
  for (const n of layout.nodes) {
    for (const req of info.get(n.id)?.requires ?? []) {
      const from = byId.get(req)
      if (!from) continue
      if (
        n.side === 'spine' &&
        from.side === 'spine' &&
        prevOnSpine.get(n.id) === req
      )
        continue
      out.push(
        `<path class="rm-req" data-from="${esc(req)}" data-to="${esc(n.id)}" d="${edgePath(from, n)}"/>`,
      )
    }
  }
  for (const box of layout.choices) {
    const tagW = Math.max(60, opts.pickOne.length * 7 + 16)
    const tx = layout.spineX - tagW / 2
    out.push(
      `<g class="rm-choice"><rect x="${r(box.x)}" y="${r(box.y)}" width="${r(box.w)}" height="${r(box.h)}" rx="12"/>` +
        `<rect class="rm-choice__tag" x="${r(tx)}" y="${r(box.y - 8)}" width="${tagW}" height="16" rx="8"/>` +
        `<text x="${layout.spineX}" y="${r(box.y + 4)}" text-anchor="middle">${esc(opts.pickOne)}</text></g>`,
    )
  }
  layout.stages.forEach((s, i) => {
    const text = `${opts.number ? opts.number(i + 1) : i + 1}. ${s.title}`
    const w = Math.min(layout.width - 24, Math.max(90, text.length * 8 + 28))
    out.push(
      `<g class="rm-stage-mark"><rect x="${r(layout.spineX - w / 2)}" y="${s.y + 10}" width="${r(w)}" height="30" rx="15"/>` +
        `<text x="${layout.spineX}" y="${s.y + 30}" text-anchor="middle">${esc(text)}</text></g>`,
    )
  })
  for (const n of layout.nodes) {
    const meta = info.get(n.id)
    const content = meta?.contentState ?? 'none'
    const cx = n.x + n.w / 2
    const lineY =
      n.lines.length === 1
        ? [n.y + n.h / 2 + 5]
        : [n.y + n.h / 2 - 3, n.y + n.h / 2 + 13]
    const dotX = opts.rtl ? n.x + 12 : n.x + n.w - 12
    out.push(
      `<a href="#n-${esc(n.id)}" class="rm-node rm-node--${n.importance}" data-node="${esc(n.id)}" data-content="${esc(content)}" aria-label="${esc(meta?.label ?? n.id)}">` +
        `<rect x="${r(n.x)}" y="${r(n.y)}" width="${NODE_W}" height="${NODE_H}" rx="9"/>` +
        n.lines
          .map(
            (line, i) =>
              `<text x="${r(cx)}" y="${r(lineY[i])}" text-anchor="middle">${esc(line)}</text>`,
          )
          .join('') +
        (content === 'on-site' || content === 'partial'
          ? `<circle class="rm-dot rm-dot--${content}" cx="${r(dotX)}" cy="${r(n.y + 11)}" r="4"/>`
          : '') +
        `<path class="rm-check" d="M${r(dotX - 4)} ${r(n.y + n.h - 12)}l3 3l6-6"/>` +
        `</a>`,
    )
  }
  const described = opts.describedBy
    ? ` aria-describedby="${esc(opts.describedBy)}"`
    : ''
  return (
    `<svg class="rm-map" viewBox="0 0 ${layout.width} ${r(layout.height)}" width="${layout.width}" height="${r(layout.height)}" role="group" aria-label="${esc(opts.label)}"${described} direction="${opts.rtl ? 'rtl' : 'ltr'}">` +
    out.join('') +
    `</svg>`
  )
}
