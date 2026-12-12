/**
 * Reader state of roadmap steps (ROADMAP-V1 §3.4–3.5). Pure functions over the
 * local learning store, plus the "I know this" toggle. Never throws.
 */
import { load, save, type LxStore } from './progress'

export type ReaderState = 'todo' | 'doing' | 'done' | 'known'

/** State of one step from the lessons it links to (`course/lesson` keys). */
export function nodeState(
  store: LxStore,
  roadmap: string,
  nodeId: string,
  keys: string[],
): ReaderState {
  if (store.known?.[roadmap]?.[nodeId]) return 'known'
  if (!keys.length) return 'todo'
  let done = 0
  let started = false
  for (const key of keys) {
    const lesson = store.lessons[key]
    if (!lesson) continue
    if (lesson.done) done++
    if (lesson.done || lesson.seen.length) started = true
  }
  if (done === keys.length) return 'done'
  return started ? 'doing' : 'todo'
}

export const isComplete = (s: ReaderState) => s === 'done' || s === 'known'

export interface OrderedNode {
  id: string
  importance: string
  requires: string[]
}

/**
 * First core (or choice) step, in roadmap order, that is not complete and whose
 * requirements are all complete. A choice group counts as complete when one of
 * its steps is. Null when every core step is complete.
 */
export function nextStep(
  order: (OrderedNode & { choice?: string | null })[],
  state: (id: string) => ReaderState,
): string | null {
  const groupDone = new Set<string>()
  for (const n of order)
    if (n.importance === 'choice' && n.choice && isComplete(state(n.id)))
      groupDone.add(n.choice)
  const complete = (id: string) => {
    const n = order.find((o) => o.id === id)
    if (n?.importance === 'choice' && n.choice && groupDone.has(n.choice))
      return true
    return isComplete(state(id))
  }
  let fallback: string | null = null
  for (const n of order) {
    if (n.importance === 'optional' || complete(n.id)) continue
    if (n.requires.every(complete)) return n.id
    fallback ??= n.id
  }
  return fallback
}

/** Share of core steps that are complete, 0–1 (choice groups count once). */
export function coreProgress(
  order: (OrderedNode & { choice?: string | null })[],
  state: (id: string) => ReaderState,
): number {
  const units = new Map<string, boolean>()
  for (const n of order) {
    if (n.importance === 'optional') continue
    const unit = n.importance === 'choice' && n.choice ? `c:${n.choice}` : n.id
    units.set(unit, (units.get(unit) ?? false) || isComplete(state(n.id)))
  }
  if (!units.size) return 0
  return [...units.values()].filter(Boolean).length / units.size
}

export function isKnown(roadmap: string, nodeId: string): boolean {
  return Boolean(load().known?.[roadmap]?.[nodeId])
}

export function setKnown(roadmap: string, nodeId: string, on: boolean): void {
  const store = load()
  store.known ??= {}
  if (on) {
    store.known[roadmap] ??= {}
    store.known[roadmap][nodeId] ??= Date.now()
  } else if (store.known[roadmap]) {
    delete store.known[roadmap][nodeId]
    if (!Object.keys(store.known[roadmap]).length) delete store.known[roadmap]
  }
  save()
}
