/** Learning game rules, pure and testable (Learning v2 P4-03, P4-05). */
import type { GameDay, GameState, LxStore } from './progress'

export interface BadgeRule {
  type: string
  n?: number
  min?: number
  chapter?: string
}

export interface BadgeDef {
  slug: string
  title: string
  description: string
  icon: string
  rule: BadgeRule
}

export interface GameConfig {
  rules: Record<string, number>
  level_step: number
  levels: string[]
  celebrations: Record<string, string>
  badges: BadgeDef[]
}

/** A gap between two events counts as reading time up to this long. */
export const MAX_GAP_MS = 120_000
const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day, `YYYY-MM-DD`. */
export function dayKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Shift a day key by whole days (noon avoids DST edges). */
export function shiftDay(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d, 12).getTime() + n * DAY_MS)
}

/** Monday of the day's week, as a day key. */
export function weekKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const wd = (new Date(y, m - 1, d, 12).getDay() + 6) % 7
  return shiftDay(key, -wd)
}

export function levelOf(xp: number, step: number): number {
  return Math.floor(Math.max(0, xp) / Math.max(1, step)) + 1
}

export function levelName(levels: string[], level: number): string {
  return levels.length ? levels[Math.min(level, levels.length) - 1] : ''
}

export function today(g: GameState, now: number): GameDay {
  const k = dayKey(now)
  return (g.days[k] ??= { s: 0, xp: 0, l: 0, c: 0 })
}

/** Pay `xp` once per `key`. Returns what was paid (0 if already paid). */
export function award(
  g: GameState,
  key: string,
  xp: number,
  now: number,
): number {
  if (g.ledger[key] || xp <= 0) {
    g.ledger[key] = true
    return 0
  }
  g.ledger[key] = true
  g.xp += xp
  today(g, now).xp += xp
  return xp
}

/** Add the time since the previous event, capped, to today's reading time. */
export function addTime(g: GameState, now: number): void {
  if (g.lastAt && now > g.lastAt)
    today(g, now).s += Math.round(Math.min(now - g.lastAt, MAX_GAP_MS) / 1000)
  g.lastAt = now
}

export function isActive(d: GameDay | undefined): boolean {
  return !!d && (d.l >= 1 || d.c >= 5 || d.s >= 600)
}

/** Extend the streak when today has just become active. True if it grew. */
export function touchStreak(g: GameState, now: number): boolean {
  const k = dayKey(now)
  const s = g.streak
  if (s.last === k || !isActive(g.days[k])) return false
  const week = weekKey(k)
  if (s.last === shiftDay(k, -1)) s.current += 1
  else if (s.last === shiftDay(k, -2) && s.freezeWeek !== week) {
    s.current += 1
    s.freezeWeek = week
  } else s.current = 1
  s.last = k
  s.best = Math.max(s.best, s.current)
  return true
}

/** The streak as it stands today (0 once it has lapsed). */
export function currentStreak(g: GameState, now: number): number {
  const k = dayKey(now)
  const s = g.streak
  if (!s.last) return 0
  if (s.last === k || s.last === shiftDay(k, -1)) return s.current
  if (s.last === shiftDay(k, -2) && s.freezeWeek !== weekKey(k))
    return s.current
  return 0
}

/** Quiz ids per lesson slug, per chapter slug, for one course. */
export type ChapterQuizzes = Record<string, Record<string, string[]>>

export interface BadgeContext {
  course?: string
  chapters?: ChapterQuizzes
}

export function chapterMastered(
  store: LxStore,
  course: string,
  lessons: Record<string, string[]>,
): boolean {
  const ids = Object.entries(lessons)
  if (!ids.length) return false
  return ids.every(([slug, quizIds]) => {
    const quiz = store.lessons[`${course}/${slug}`]?.quiz ?? {}
    return quizIds.every((id) => quiz[id]?.ok && quiz[id].tries === 1)
  })
}

const countKeys = (g: GameState, prefix: string) =>
  Object.keys(g.ledger).filter((k) => k.startsWith(prefix)).length

/** True when the rule is met; null when the page lacks the data to judge it. */
export function ruleMet(
  rule: BadgeRule,
  store: LxStore,
  ctx: BadgeContext,
  now: number,
): boolean | null {
  const g = store.game
  const n = rule.n ?? 1
  switch (rule.type) {
    case 'lessons_done':
      return Object.values(store.lessons).filter((l) => l.done).length >= n
    case 'quiz_streak':
      return g.bestRun >= n
    case 'streak_days':
      return Math.max(g.streak.best, currentStreak(g, now)) >= n
    case 'goals_reached':
      return countKeys(g, 'goal:') >= n
    case 'spot_correct':
      return countKeys(g, 'spot:') >= n
    case 'cards_reviewed':
      return g.cards >= n
    case 'exam_score':
      return Object.entries(store.exams).some(
        ([key, list]) =>
          (!rule.chapter || key.endsWith(`/${rule.chapter}`)) &&
          list.some(
            (r) => r.max > 0 && (100 * r.score) / r.max >= (rule.min ?? 100),
          ),
      )
    case 'chapter_mastered': {
      const lessons = rule.chapter ? ctx.chapters?.[rule.chapter] : undefined
      if (!ctx.course || !lessons) return null
      return chapterMastered(store, ctx.course, lessons)
    }
    default:
      return null
  }
}

/** Unlock every badge whose rule is now met; returns the new ones. */
export function checkBadges(
  store: LxStore,
  defs: BadgeDef[],
  ctx: BadgeContext,
  now: number,
): BadgeDef[] {
  const fresh: BadgeDef[] = []
  for (const b of defs) {
    if (store.game.badges[b.slug]) continue
    if (ruleMet(b.rule, store, ctx, now)) {
      store.game.badges[b.slug] = now
      fresh.push(b)
    }
  }
  return fresh
}

/** Lesson node state on the course map (P4-04). */
export type NodeState = 'todo' | 'locked' | 'doing' | 'done' | 'mastered'

export function lessonState(
  store: LxStore,
  course: string,
  slug: string,
  quizIds: string[],
  requires: string[],
): NodeState {
  const p = store.lessons[`${course}/${slug}`]
  if (p?.done) {
    const mastered =
      quizIds.length > 0 &&
      quizIds.every((id) => p.quiz[id]?.ok && p.quiz[id].tries === 1)
    return mastered ? 'mastered' : 'done'
  }
  if (p && (p.seen.length || Object.keys(p.quiz).length)) return 'doing'
  const blocked = requires.some((r) => !store.lessons[`${course}/${r}`]?.done)
  return blocked ? 'locked' : 'todo'
}
