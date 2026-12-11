/**
 * Roadmap map layout (ROADMAP-V1 §6.3). Pure and deterministic: the same
 * stages always give the same positions, so the SVG can be built at build time
 * and snapshot-tested. Authors never write coordinates.
 *
 * - A vertical spine runs down the middle; stages follow each other on it.
 * - Core nodes sit on the spine, one per row, in the order written.
 * - A choice group ("pick one") takes whole rows, up to three nodes a row.
 * - Optional nodes branch off the spine, alternating start and end side, on
 *   rows that hold a single core node (extra rows are added when needed).
 * - `rtl` mirrors the x axis, so "start" is always where reading begins.
 */

export type Importance = 'core' | 'optional' | 'choice'

export interface LayoutNode {
  id: string
  label: string
  importance: Importance | string
  choice?: string | null
  requires?: string[]
}

export interface LayoutStage {
  id: string
  title: string
  nodes: LayoutNode[]
}

export interface Placed {
  id: string
  x: number
  y: number
  w: number
  h: number
  side: 'spine' | 'start' | 'end'
  stage: string
  importance: Importance
  lines: string[]
}

export interface ChoiceBox {
  group: string
  x: number
  y: number
  w: number
  h: number
}

export interface StageMark {
  id: string
  title: string
  y: number
}

export interface Layout {
  width: number
  height: number
  spineX: number
  nodes: Placed[]
  stages: StageMark[]
  choices: ChoiceBox[]
}

export const COL = 196
export const NODE_W = 172
export const NODE_H = 46
export const ROW_H = 62
export const STAGE_H = 52
export const PAD = 16
const PER_CHOICE_ROW = 3

/** Split a label into at most two lines of about `max` characters. */
export function wrapLabel(label: string, max = 20): string[] {
  const text = label.trim()
  if (text.length <= max) return [text]
  const words = text.split(/\s+/)
  let first = ''
  let i = 0
  while (i < words.length) {
    const next = first ? `${first} ${words[i]}` : words[i]
    if (next.length > max && first) break
    first = next
    i++
  }
  const rest = words.slice(i).join(' ')
  if (!rest) return [first]
  return [first, rest.length > max + 4 ? `${rest.slice(0, max + 2)}…` : rest]
}

function importanceOf(node: LayoutNode): Importance {
  return node.importance === 'optional' || node.importance === 'choice'
    ? node.importance
    : 'core'
}

type Row =
  | { kind: 'core'; node: LayoutNode; start?: LayoutNode; end?: LayoutNode }
  | { kind: 'choice'; group: string; nodes: LayoutNode[]; last: boolean }

export function layoutRoadmap(stages: LayoutStage[], rtl: boolean): Layout {
  const width = COL * 3 + PAD * 2
  const spineX = width / 2
  const xOf = (col: number) => spineX + (rtl ? -col : col) * COL
  const nodes: Placed[] = []
  const marks: StageMark[] = []
  const choices: ChoiceBox[] = []
  let y = PAD

  const place = (
    node: LayoutNode,
    stage: string,
    col: number,
    rowY: number,
    side: Placed['side'],
  ) => {
    nodes.push({
      id: node.id,
      x: xOf(col) - NODE_W / 2,
      y: rowY + (ROW_H - NODE_H) / 2,
      w: NODE_W,
      h: NODE_H,
      side,
      stage,
      importance: importanceOf(node),
      lines: wrapLabel(node.label),
    })
  }

  for (const stage of stages) {
    marks.push({ id: stage.id, title: stage.title, y })
    y += STAGE_H
    const rows: Row[] = []
    const optional: LayoutNode[] = []
    const seenGroups = new Set<string>()
    for (const node of stage.nodes) {
      const kind = importanceOf(node)
      if (kind === 'optional') optional.push(node)
      else if (kind === 'choice') {
        const group = node.choice || node.id
        if (seenGroups.has(group)) continue
        seenGroups.add(group)
        const members = stage.nodes.filter(
          (n) => importanceOf(n) === 'choice' && (n.choice || n.id) === group,
        )
        for (let i = 0; i < members.length; i += PER_CHOICE_ROW)
          rows.push({
            kind: 'choice',
            group,
            nodes: members.slice(i, i + PER_CHOICE_ROW),
            last: i + PER_CHOICE_ROW >= members.length,
          })
      } else rows.push({ kind: 'core', node })
    }
    // Optional nodes go beside core rows; add empty spine rows when needed.
    const coreRows = () => rows.filter((r) => r.kind === 'core')
    const needed = Math.ceil(optional.length / 2)
    while (coreRows().length < needed)
      rows.push({ kind: 'core', node: { id: '', label: '', importance: '' } })
    optional.forEach((node, i) => {
      const row = coreRows()[Math.floor(i / 2)] as Extract<
        Row,
        { kind: 'core' }
      >
      if (i % 2 === 0) row.start = node
      else row.end = node
    })
    let groupTop = 0
    for (const row of rows) {
      if (row.kind === 'core') {
        if (row.node.id) place(row.node, stage.id, 0, y, 'spine')
        if (row.start) place(row.start, stage.id, -1, y, 'start')
        if (row.end) place(row.end, stage.id, 1, y, 'end')
      } else {
        if (!groupTop || rows[rows.indexOf(row) - 1]?.kind !== 'choice')
          groupTop = y
        const n = row.nodes.length
        row.nodes.forEach((node, i) =>
          place(node, stage.id, i - (n - 1) / 2, y, 'spine'),
        )
        if (row.last) {
          choices.push({
            group: row.group,
            x: PAD / 2,
            y: groupTop + 2,
            w: width - PAD,
            h: y + ROW_H - groupTop - 4,
          })
          groupTop = 0
        }
      }
      y += ROW_H
    }
  }
  return {
    width,
    height: y + PAD,
    spineX,
    nodes,
    stages: marks,
    choices,
  }
}
