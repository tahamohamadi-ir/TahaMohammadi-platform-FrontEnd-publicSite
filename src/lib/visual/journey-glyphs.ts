/**
 * Small line drawings for the journey path, one per kind of stage: a floor
 * plan (space), a framed image (image), a wireframe (interface), a node graph
 * (system) and a signal that turns clean (signal). All strokes carry
 * pathLength="1" so CSS can draw them in. Pure strings, no DOM.
 */
import { mulberry32 } from './q2v'

export const GLYPH_KINDS = ['plan', 'frame', 'wire', 'nodes', 'signal'] as const
export type GlyphKind = (typeof GLYPH_KINDS)[number]

const p = (d: string, cls = ''): string =>
  `<path pathLength="1"${cls ? ` class="${cls}"` : ''} d="${d}"/>`

/** The glyph kind for the i-th stage (kinds repeat after five stages). */
export function glyphKindFor(index: number): GlyphKind {
  return GLYPH_KINDS[
    ((index % GLYPH_KINDS.length) + GLYPH_KINDS.length) % GLYPH_KINDS.length
  ]
}

function signalPath(): string {
  const rnd = mulberry32(2026)
  let d = ''
  for (let x = 20; x <= 220; x += 4) {
    const t = (x - 20) / 200
    const calm = Math.max(0, 1 - t / 0.7)
    const y = 80 + (Math.sin(x * 0.2) * 0.6 + (rnd() - 0.5)) * 34 * calm
    d += `${x === 20 ? 'M' : 'L'}${x} ${y.toFixed(1)}`
  }
  return d
}

const BODIES: Record<GlyphKind, () => string> = {
  plan: () =>
    p('M24 24H216V136H24Z') +
    p('M96 24V84M96 84H24') +
    p('M150 136V96M150 96H216') +
    p('M60 136A22 22 0 0 1 82 114', 'jp-soft') +
    p('M40 112C84 112 112 60 188 60', 'jp-accent jp-dash') +
    '<circle class="jp-dot" cx="188" cy="60" r="6"/>',
  frame: () =>
    p('M32 24H208V136H32Z') +
    p('M91 24V136M149 24V136M32 71H208M32 89H208', 'jp-soft') +
    p('M32 136L208 24', 'jp-soft jp-dash') +
    '<circle class="jp-ring jp-accent" cx="91" cy="71" r="20"/>' +
    '<circle class="jp-dot" cx="149" cy="89" r="5"/>',
  wire: () =>
    p('M28 24H212V136H28Z') +
    p('M28 46H212', 'jp-soft') +
    '<circle class="jp-dot" cx="42" cy="35" r="3"/><circle class="jp-dot" cx="54" cy="35" r="3"/><circle class="jp-dot" cx="66" cy="35" r="3"/>' +
    p('M44 62H112V104H44Z') +
    p('M128 62H196V76H128ZM128 88H196V100H128Z', 'jp-soft') +
    p('M128 112H170V126H128Z', 'jp-accent'),
  nodes: () =>
    p(
      'M50 80L110 40M50 80L110 120M110 40L170 80M110 120L170 80M170 80H210',
      'jp-soft',
    ) +
    [
      [50, 80],
      [110, 40],
      [110, 120],
      [170, 80],
    ]
      .map(([x, y]) => `<circle class="jp-ring" cx="${x}" cy="${y}" r="9"/>`)
      .join('') +
    '<circle class="jp-dot jp-accent-fill" cx="210" cy="80" r="7"/>',
  signal: () =>
    p('M20 132H220', 'jp-soft') +
    p(signalPath(), 'jp-accent') +
    p('M168 56V132', 'jp-soft jp-dash'),
}

/** SVG markup for one glyph. */
export function glyphMarkup(kind: GlyphKind): string {
  return `<svg class="jp-glyph" viewBox="0 0 240 160" width="240" height="160" aria-hidden="true" focusable="false">${BODIES[kind]()}</svg>`
}

export interface JourneyStage {
  label: string
  period: string
  title: string
  org: string
  body: string
  carries: string
}

/** Well-formed stages only: label, period and title are required. */
export function cleanStages(raw: unknown): JourneyStage[] {
  if (!Array.isArray(raw)) return []
  const text = (value: unknown): string =>
    typeof value === 'string' ? value.trim() : ''
  const stages: JourneyStage[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const stage = {
      label: text(row.label),
      period: text(row.period),
      title: text(row.title),
      org: text(row.org),
      body: text(row.body),
      carries: text(row.carries),
    }
    if (stage.label && stage.period && stage.title) stages.push(stage)
  }
  return stages
}
