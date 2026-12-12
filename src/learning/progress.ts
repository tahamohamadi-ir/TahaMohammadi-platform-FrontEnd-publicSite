/** Per-browser learning progress (Learning plan §3.5, v2 P4-02). Never throws. */

export interface LessonProgress {
  seen: number[]
  done: boolean
  quiz: Record<string, { ok: boolean; tries: number; at: number }>
}

export interface ExamResult {
  at: number
  score: number
  max: number
  byTag: Record<string, [number, number]>
}

/** One local day: seconds read, XP, lessons finished, cards reviewed. */
export interface GameDay {
  s: number
  xp: number
  l: number
  c: number
}

export interface GameState {
  xp: number
  days: Record<string, GameDay>
  streak: { current: number; best: number; last: string; freezeWeek: string }
  badges: Record<string, number>
  goal: 10 | 20 | 30
  celebrate: boolean
  /** Keys of rewards already paid, so the same action never pays twice. */
  ledger: Record<string, true>
  /** Running counters for badge rules. */
  run: number
  bestRun: number
  cards: number
  lastAt: number
}

export interface LxStore {
  v: 2
  prefs: { mode?: 'step' | 'full'; core?: boolean }
  lessons: Record<string, LessonProgress>
  cards: Record<string, { box: number; due: number }>
  /** Chapter exam history per `course/chapter`, newest last (P5-02). */
  exams: Record<string, ExamResult[]>
  game: GameState
  /** Roadmap steps marked "I know this" (ROADMAP-V1): roadmap -> node -> time (ms). */
  known?: Record<string, Record<string, number>>
}

const KEY = 'lx:v2'
const OLD_KEY = 'lx:v1'
let memory: LxStore | null = null
const saveHooks: (() => void)[] = []

/**
 * The admin editor preview (P2-02) shares the site's origin; it sets this
 * flag so answering a quiz there never touches the owner's real progress.
 */
const ephemeral = () =>
  (globalThis as { __lxEphemeral?: boolean }).__lxEphemeral === true

/** Run `fn` after every save (the sync module schedules an upload). */
export function onSave(fn: () => void): void {
  saveHooks.push(fn)
}

export function emptyGame(): GameState {
  return {
    xp: 0,
    days: {},
    streak: { current: 0, best: 0, last: '', freezeWeek: '' },
    badges: {},
    goal: 10,
    celebrate: true,
    ledger: {},
    run: 0,
    bestRun: 0,
    cards: 0,
    lastAt: 0,
  }
}

export function empty(): LxStore {
  return {
    v: 2,
    prefs: {},
    lessons: {},
    cards: {},
    exams: {},
    game: emptyGame(),
    known: {},
  }
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

/** Turn any stored or imported shape (v1 or v2) into a valid v2 store. */
export function normalize(raw: unknown): LxStore | null {
  if (!isObj(raw) || (raw.v !== 1 && raw.v !== 2)) return null
  const out = empty()
  if (isObj(raw.prefs)) out.prefs = raw.prefs as LxStore['prefs']
  if (isObj(raw.lessons)) {
    for (const [k, l] of Object.entries(raw.lessons)) {
      if (!isObj(l)) continue
      out.lessons[k] = {
        seen: Array.isArray(l.seen)
          ? l.seen.filter((n): n is number => typeof n === 'number')
          : [],
        done: l.done === true,
        quiz: isObj(l.quiz) ? (l.quiz as LessonProgress['quiz']) : {},
      }
    }
  }
  if (isObj(raw.cards)) out.cards = raw.cards as LxStore['cards']
  if (isObj(raw.known)) {
    for (const [slug, nodes] of Object.entries(raw.known)) {
      if (!isObj(nodes)) continue
      const kept: Record<string, number> = {}
      for (const [id, at] of Object.entries(nodes))
        if (typeof at === 'number' && Number.isFinite(at)) kept[id] = at
      if (Object.keys(kept).length) out.known![slug] = kept
    }
  }
  if (isObj(raw.exams)) {
    for (const [k, e] of Object.entries(raw.exams)) {
      const list = Array.isArray(e) ? e : [e]
      out.exams[k] = list
        .filter(isObj)
        .filter((r) => typeof r.score === 'number' && typeof r.max === 'number')
        .map((r) => ({
          at: Number(r.at) || 0,
          score: r.score as number,
          max: r.max as number,
          byTag: isObj(r.byTag) ? (r.byTag as ExamResult['byTag']) : {},
        }))
    }
  }
  if (isObj(raw.game)) {
    const g = raw.game
    const base = out.game
    out.game = {
      ...base,
      xp: Math.max(0, Number(g.xp) || 0),
      days: isObj(g.days) ? (g.days as GameState['days']) : {},
      streak: isObj(g.streak)
        ? { ...base.streak, ...(g.streak as GameState['streak']) }
        : base.streak,
      badges: isObj(g.badges) ? (g.badges as GameState['badges']) : {},
      goal: g.goal === 20 || g.goal === 30 ? g.goal : 10,
      celebrate: g.celebrate !== false,
      ledger: isObj(g.ledger) ? (g.ledger as GameState['ledger']) : {},
      run: Number(g.run) || 0,
      bestRun: Number(g.bestRun) || 0,
      cards: Number(g.cards) || 0,
      lastAt: Number(g.lastAt) || 0,
    }
  }
  return out
}

export function load(): LxStore {
  if (memory) return memory
  if (ephemeral()) return (memory = empty())
  try {
    const raw =
      localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? 'null'
    memory = normalize(JSON.parse(raw)) ?? empty()
  } catch {
    memory = empty()
  }
  return memory
}

export function save(): void {
  if (ephemeral()) return
  try {
    localStorage.setItem(KEY, JSON.stringify(load()))
  } catch {
    /* private mode or blocked storage: keep progress in memory only */
  }
  for (const fn of saveHooks) {
    try {
      fn()
    } catch {
      /* a hook must never break saving */
    }
  }
}

export function lesson(key: string): LessonProgress {
  const store = load()
  store.lessons[key] ??= { seen: [], done: false, quiz: {} }
  return store.lessons[key]
}

export function exportProgress(): string {
  return JSON.stringify(load())
}

/** Merge two stores, keeping the most progress from each (P4-02). */
export function merge(a: LxStore, b: LxStore): LxStore {
  const out = normalize(JSON.parse(JSON.stringify(a))) ?? empty()
  for (const [k, l] of Object.entries(b.lessons)) {
    const cur = (out.lessons[k] ??= { seen: [], done: false, quiz: {} })
    cur.seen = [...new Set([...cur.seen, ...l.seen])].sort((x, y) => x - y)
    cur.done ||= l.done
    for (const [id, q] of Object.entries(l.quiz)) {
      const mine = cur.quiz[id]
      if (!mine || (!mine.ok && q.ok)) cur.quiz[id] = q
    }
  }
  for (const [id, c] of Object.entries(b.cards)) {
    const mine = out.cards[id]
    if (!mine || c.box > mine.box) out.cards[id] = c
  }
  for (const [k, list] of Object.entries(b.exams)) {
    const seen = new Set((out.exams[k] ?? []).map((r) => r.at))
    out.exams[k] = [
      ...(out.exams[k] ?? []),
      ...list.filter((r) => !seen.has(r.at)),
    ]
      .sort((x, y) => x.at - y.at)
      .slice(-20)
  }
  for (const [slug, nodes] of Object.entries(b.known ?? {})) {
    const mine = (out.known![slug] ??= {})
    for (const [id, at] of Object.entries(nodes))
      mine[id] = Math.min(mine[id] ?? at, at)
  }
  const g = out.game
  const h = b.game
  g.xp = Math.max(g.xp, h.xp)
  for (const [d, v] of Object.entries(h.days)) {
    const m = g.days[d]
    g.days[d] = m
      ? {
          s: Math.max(m.s, v.s),
          xp: Math.max(m.xp, v.xp),
          l: Math.max(m.l, v.l),
          c: Math.max(m.c, v.c),
        }
      : v
  }
  for (const [s, at] of Object.entries(h.badges))
    g.badges[s] = Math.min(g.badges[s] ?? at, at)
  Object.assign(g.ledger, h.ledger)
  if (h.streak.last > g.streak.last)
    g.streak = { ...h.streak, best: Math.max(h.streak.best, g.streak.best) }
  else g.streak.best = Math.max(g.streak.best, h.streak.best)
  g.bestRun = Math.max(g.bestRun, h.bestRun)
  g.cards = Math.max(g.cards, h.cards)
  g.lastAt = Math.max(g.lastAt, h.lastAt)
  return out
}

/** Merge an exported file into this browser's progress. False if invalid. */
export function importProgress(text: string): boolean {
  let other: LxStore | null
  try {
    other = normalize(JSON.parse(text))
  } catch {
    return false
  }
  if (!other) return false
  mergeIn(other)
  return true
}

/** Merge another store (a file or another device) into this one and save. */
export function mergeIn(other: LxStore): void {
  memory = merge(load(), other)
  save()
}

/** Test hook: forget the in-memory copy. */
export function _reset(): void {
  memory = null
}
