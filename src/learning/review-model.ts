/** Leitner scheduling for card review (Learning v2 P5-06). Pure. */
export const DAY = 86_400_000
/** Days until the next review, indexed by box (1 = new or forgotten: today). */
export const INTERVALS = [0, 0, 1, 3, 7, 16]
export const MAX_BOX = 5

export type Grade = 0 | 1 | 2 // again | hard | good

export interface CardState {
  box: number
  due: number
}

export function schedule(
  card: CardState,
  grade: Grade,
  now: number,
): CardState {
  const box = Math.min(MAX_BOX, Math.max(1, card.box || 1))
  if (grade === 0) return { box: 1, due: now }
  if (grade === 1)
    return { box, due: now + Math.max(1, INTERVALS[box] / 2) * DAY }
  const next = Math.min(MAX_BOX, box + 1)
  return { box: next, due: now + INTERVALS[next] * DAY }
}

export function isDue(card: CardState, now: number): boolean {
  return card.due <= now
}

/** Due card ids, oldest due first, limited to the ones the page knows. */
export function dueIds(
  deck: Record<string, CardState>,
  known: Set<string>,
  now: number,
): string[] {
  return Object.entries(deck)
    .filter(([id, c]) => known.has(id) && isDue(c, now))
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id)
}

/** Whole days from now until `due` (0 = today). */
export function daysUntil(due: number, now: number): number {
  return Math.max(0, Math.ceil((due - now) / DAY))
}
