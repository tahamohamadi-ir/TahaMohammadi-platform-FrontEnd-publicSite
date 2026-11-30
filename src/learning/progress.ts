/** Per-browser learning progress (Learning plan §3.5). Never throws. */

export interface LessonProgress {
  seen: number[]
  done: boolean
  quiz: Record<string, { ok: boolean; tries: number; at: number }>
}

export interface LxStore {
  v: 1
  prefs: { mode?: 'step' | 'full'; core?: boolean }
  lessons: Record<string, LessonProgress>
  cards: Record<string, { box: number; due: number }>
  /** Chapter exams: last result per `course/chapter` (Learning v2 P5-02). */
  exams?: Record<string, { score: number; max: number; at: number }>
}

const KEY = 'lx:v1'
let memory: LxStore | null = null

function empty(): LxStore {
  return { v: 1, prefs: {}, lessons: {}, cards: {} }
}

export function load(): LxStore {
  if (memory) return memory
  try {
    const raw = JSON.parse(
      localStorage.getItem(KEY) ?? 'null',
    ) as LxStore | null
    memory = raw && raw.v === 1 ? { ...empty(), ...raw } : empty()
  } catch {
    memory = empty()
  }
  return memory
}

export function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(load()))
  } catch {
    /* private mode or blocked storage: keep progress in memory only */
  }
}

export function lesson(key: string): LessonProgress {
  const store = load()
  store.lessons[key] ??= { seen: [], done: false, quiz: {} }
  return store.lessons[key]
}
