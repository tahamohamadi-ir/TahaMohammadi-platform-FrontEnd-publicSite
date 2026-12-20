/**
 * Multi-layer atmospheric SVG artworks for the journey timeline, one per
 * stage: isometric architectural space (`plan`), layered editorial optics
 * (`frame`), interactive floating UI (`wire`), distributed system topology
 * (`nodes`), and neural/EEG harmonic waves (`signal`). All primary strokes
 * carry pathLength="1" for CSS draw/flow animations. Pure strings, no DOM.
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

function harmonicWave(
  yBase: number,
  amp: number,
  freq: number,
  phase: number,
  seed: number,
  closeBottom?: number,
): string {
  const rnd = mulberry32(seed)
  let d = ''
  for (let x = 16; x <= 264; x += 6) {
    const t = (x - 16) / 248
    const env = Math.sin(t * Math.PI)
    const noise = (rnd() - 0.5) * 3.2 * (1 - t * 0.6)
    const y = yBase + Math.sin(t * Math.PI * freq + phase) * amp * env + noise
    d += `${x === 16 ? 'M' : 'L'}${x} ${y.toFixed(1)}`
  }
  if (closeBottom !== undefined) {
    d += `L264 ${closeBottom}L16 ${closeBottom}Z`
  }
  return d
}

const BODIES: Record<GlyphKind, () => string> = {
  plan: () =>
    '<defs>' +
    '<linearGradient id="jp-g-plan" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/>' +
    '</linearGradient>' +
    '<radialGradient id="jp-g-plan-glow" cx="62%" cy="42%" r="48%">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.24"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>' +
    '</radialGradient>' +
    '</defs>' +
    '<ellipse cx="168" cy="84" rx="108" ry="62" fill="url(#jp-g-plan-glow)"/>' +
    '<polygon class="jp-plane" points="140,28 242,76 140,124 38,76" fill="url(#jp-g-plan)"/>' +
    '<polygon class="jp-plane-soft" points="140,46 242,94 140,142 38,94"/>' +
    '<polygon class="jp-plane-edge" points="38,76 140,124 140,152 38,104"/>' +
    '<polygon class="jp-plane-edge jp-plane-edge--dark" points="140,124 242,76 242,104 140,152"/>' +
    p('M89,52 L191,100 M191,52 L89,100', 'jp-soft') +
    p('M74,82 L134,54 L168,70', 'jp-soft') +
    p('M112,110 A28,14 0 0 1 162,92', 'jp-soft jp-dash') +
    p('M66,92 C108,112 138,54 198,74', 'jp-accent jp-flow') +
    '<g class="jp-float">' +
    '<circle class="jp-accent-halo jp-pulse" cx="198" cy="74" r="11"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="198" cy="74" r="4.5"/>' +
    '</g>' +
    '<g class="jp-float jp-float--slow">' +
    '<polygon class="jp-prism" points="86,44 114,57 86,70 58,57"/>' +
    '<line class="jp-soft" x1="86" y1="70" x2="86" y2="92"/>' +
    '</g>',

  frame: () =>
    '<defs>' +
    '<linearGradient id="jp-g-frame" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.04"/>' +
    '</linearGradient>' +
    '<linearGradient id="jp-g-frame-b" x1="1" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="var(--flag)" stop-opacity="0.28"/>' +
    '<stop offset="100%" stop-color="var(--flag)" stop-opacity="0.02"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect class="jp-float jp-float--slow jp-plate" x="44" y="34" width="126" height="92" rx="10" fill="url(#jp-g-frame-b)"/>' +
    '<rect class="jp-plate jp-plate--main" x="72" y="24" width="156" height="112" rx="10" fill="url(#jp-g-frame)"/>' +
    p('M124,24 V136 M176,24 V136 M72,61 H228 M72,98 H228', 'jp-soft') +
    p('M72,136 L228,24', 'jp-soft jp-dash') +
    '<g class="jp-orbit" style="transform-origin:124px 61px">' +
    '<circle class="jp-ring jp-accent jp-dash-ring" cx="124" cy="61" r="28"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="124" cy="33" r="3"/>' +
    '</g>' +
    '<circle class="jp-accent-halo jp-pulse" cx="124" cy="61" r="14"/>' +
    '<circle class="jp-ring jp-accent" cx="124" cy="61" r="9"/>' +
    '<rect class="jp-float jp-chip" x="150" y="90" width="94" height="58" rx="8"/>' +
    '<rect class="jp-chip-bar jp-chip-bar--accent" x="164" y="106" width="44" height="6" rx="3"/>' +
    '<rect class="jp-chip-bar" x="164" y="118" width="66" height="5" rx="2.5"/>' +
    '<rect class="jp-chip-bar" x="164" y="129" width="52" height="5" rx="2.5"/>',

  wire: () =>
    '<defs>' +
    '<linearGradient id="jp-g-wire" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect class="jp-plate jp-plate--main" x="34" y="24" width="212" height="128" rx="12" fill="url(#jp-g-wire)"/>' +
    '<line class="jp-soft" x1="34" y1="48" x2="246" y2="48"/>' +
    '<circle class="jp-dot" cx="50" cy="36" r="3"/>' +
    '<circle class="jp-dot" cx="62" cy="36" r="3"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="74" cy="36" r="3"/>' +
    '<rect class="jp-chip-bar" x="168" y="33" width="60" height="6" rx="3"/>' +
    '<rect class="jp-ui-block" x="48" y="62" width="84" height="72" rx="8"/>' +
    p('M60,118 L78,98 L98,108 L120,80', 'jp-accent jp-flow') +
    '<circle class="jp-dot jp-accent-fill" cx="120" cy="80" r="3.5"/>' +
    '<rect class="jp-chip-bar" x="146" y="64" width="82" height="8" rx="4"/>' +
    '<rect class="jp-chip-bar" x="146" y="80" width="64" height="6" rx="3"/>' +
    '<rect class="jp-chip-bar" x="146" y="92" width="74" height="6" rx="3"/>' +
    '<rect class="jp-cta-pill" x="146" y="110" width="64" height="22" rx="11"/>' +
    '<circle class="jp-accent-halo jp-pulse" cx="182" cy="121" r="14"/>' +
    '<g class="jp-cursor">' +
    '<polygon class="jp-cursor-shape" points="184,120 184,142 190,136 196,146 200,144 194,134 202,134"/>' +
    '</g>' +
    '<rect class="jp-float jp-float--slow jp-toast" x="18" y="122" width="78" height="36" rx="8"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="32" cy="140" r="4"/>' +
    '<rect class="jp-chip-bar" x="42" y="137" width="44" height="6" rx="3"/>',

  nodes: () =>
    '<defs>' +
    '<linearGradient id="jp-g-nodes" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.06"/>' +
    '<stop offset="50%" stop-color="var(--accent)" stop-opacity="0.22"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<ellipse cx="140" cy="90" rx="122" ry="62" fill="url(#jp-g-nodes)"/>' +
    p('M46,90 C84,90 88,46 132,46', 'jp-soft') +
    p('M46,90 C84,90 88,90 132,90', 'jp-soft') +
    p('M46,90 C84,90 88,134 132,134', 'jp-soft') +
    p('M132,46 C176,46 184,90 228,90', 'jp-soft') +
    p('M132,90 C176,90 184,90 228,90', 'jp-soft') +
    p('M132,134 C176,134 184,90 228,90', 'jp-soft') +
    p('M46,90 C84,90 88,46 132,46', 'jp-accent jp-flow') +
    p('M46,90 C84,90 88,134 132,134', 'jp-accent jp-flow jp-flow--delay') +
    p('M132,46 C176,46 184,90 228,90', 'jp-accent jp-flow jp-flow--delay') +
    p('M132,90 C176,90 184,90 228,90', 'jp-accent jp-flow') +
    p('M132,134 C176,134 184,90 228,90', 'jp-accent jp-flow') +
    '<circle class="jp-node-bg" cx="46" cy="90" r="16"/>' +
    '<circle class="jp-ring" cx="46" cy="90" r="10"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="46" cy="90" r="4"/>' +
    '<g class="jp-float">' +
    '<rect class="jp-node-card" x="116" y="30" width="32" height="32" rx="8"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="132" cy="46" r="5"/>' +
    '</g>' +
    '<rect class="jp-node-card jp-node-card--accent" x="116" y="74" width="32" height="32" rx="8"/>' +
    '<circle class="jp-accent-halo jp-pulse" cx="132" cy="90" r="11"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="132" cy="90" r="4.5"/>' +
    '<g class="jp-float jp-float--slow">' +
    '<rect class="jp-node-card" x="116" y="118" width="32" height="32" rx="8"/>' +
    '<circle class="jp-dot" cx="132" cy="134" r="5"/>' +
    '</g>' +
    '<circle class="jp-accent-halo jp-pulse" cx="228" cy="90" r="22"/>' +
    '<circle class="jp-node-bg jp-node-bg--accent" cx="228" cy="90" r="16"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="228" cy="90" r="6"/>',

  signal: () =>
    '<defs>' +
    '<linearGradient id="jp-g-signal" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.34"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>' +
    '</linearGradient>' +
    '<radialGradient id="jp-g-signal-node" cx="50%" cy="50%" r="50%">' +
    '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/>' +
    '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>' +
    '</radialGradient>' +
    '</defs>' +
    '<circle cx="196" cy="60" r="68" fill="url(#jp-g-signal-node)"/>' +
    '<path d="' +
    harmonicWave(104, 34, 4.2, 0, 2026, 162) +
    '" fill="url(#jp-g-signal)"/>' +
    p(harmonicWave(104, 34, 4.2, 0, 2026), 'jp-accent jp-wave') +
    p(harmonicWave(112, 22, 6.1, 1.4, 2027), 'jp-soft jp-wave jp-wave--slow') +
    p(harmonicWave(94, 18, 3.0, 2.2, 2028), 'jp-accent jp-flow') +
    p('M16,154 H264', 'jp-soft') +
    p('M162,48 L198,64 L232,42 M198,64 L218,96', 'jp-soft jp-dash') +
    '<circle class="jp-accent-halo jp-pulse" cx="198" cy="64" r="14"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="198" cy="64" r="5"/>' +
    '<circle class="jp-ring jp-accent" cx="162" cy="48" r="5"/>' +
    '<circle class="jp-ring jp-accent" cx="232" cy="42" r="5"/>' +
    '<circle class="jp-dot jp-accent-fill" cx="218" cy="96" r="3.5"/>',
}

/** SVG markup for one bespoke multi-layer stage artwork. */
export function glyphMarkup(kind: GlyphKind): string {
  return `<svg class="jp-glyph jp-glyph--${kind}" viewBox="0 0 280 180" width="280" height="180" aria-hidden="true" focusable="false">${BODIES[kind]()}</svg>`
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
