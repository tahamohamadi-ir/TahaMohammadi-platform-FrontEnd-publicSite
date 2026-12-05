/**
 * Learning event bus (Learning v2 P4-01). Widgets, quizzes and the reader only
 * emit; gamification, mastery and exams listen. Events are `CustomEvent`s on
 * `document` named `lx:<type>`.
 */
export interface LxEvents {
  'step-seen': { lesson: string; step: number }
  'lesson-done': { lesson: string }
  'quiz-answered': {
    lesson: string
    id: string
    ok: boolean
    tries: number
    type: string
    tags: string[]
    exercise?: boolean
  }
  'predict-answered': { lesson: string; id: string; ok: boolean }
  'widget-goal': { lesson: string; id: string; moves: number }
  'card-reviewed': { id: string; grade: number; onTime: boolean }
  'exam-finished': {
    chapter: string
    score: number
    max: number
    byTag: Record<string, [number, number]>
  }
  'game-changed': Record<string, never>
}

export function emit<K extends keyof LxEvents>(
  type: K,
  detail: LxEvents[K],
  target: EventTarget = document,
): void {
  target.dispatchEvent(
    new CustomEvent(`lx:${type}`, { detail, bubbles: true, composed: true }),
  )
}

export function on<K extends keyof LxEvents>(
  type: K,
  fn: (detail: LxEvents[K], event: CustomEvent<LxEvents[K]>) => void,
  target: EventTarget = document,
): () => void {
  const handler = (e: Event) => {
    const ev = e as CustomEvent<LxEvents[K]>
    fn(ev.detail, ev)
  }
  target.addEventListener(`lx:${type}`, handler)
  return () => target.removeEventListener(`lx:${type}`, handler)
}

/** `course/lesson` key of the lesson an element belongs to ('' outside one). */
export function lessonKey(el: Element | null): string {
  const root = el?.closest<HTMLElement>('[data-lx-lesson]')
  return root ? `${root.dataset.course}/${root.dataset.lesson}` : ''
}
