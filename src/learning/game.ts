/**
 * Learning game runtime (Learning v2 P4-03, P4-05..P4-07). Listens to the `lx:`
 * events, pays XP once per action, tracks reading time and the streak, unlocks
 * badges, fills every game bar on the page and shows short celebrations.
 * Settings come from `<script type="application/json" id="lx-game">`.
 */
import { badgeSvg } from './badge-icons'
import { emit, on } from './events'
import {
  addTime,
  award,
  checkBadges,
  currentStreak,
  dayKey,
  levelName,
  levelOf,
  today,
  touchStreak,
  type BadgeContext,
  type BadgeDef,
  type ChapterQuizzes,
  type GameConfig,
} from './game-model'
import { load, save } from './progress'
import { fmt, num } from './reader-strings'

export interface GameData extends GameConfig {
  course?: string
  chapters?: ChapterQuizzes
  t: Record<string, string>
}

let data: GameData | null = null

export function gameData(): GameData | null {
  if (data) return data
  try {
    data = JSON.parse(
      document.getElementById('lx-game')?.textContent ?? 'null',
    ) as GameData | null
  } catch {
    data = null
  }
  return data
}

function motionOk(): boolean {
  return (
    load().game.celebrate &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function toast(text: string, icon?: string, burst = false): void {
  const box = document.querySelector<HTMLElement>('[data-lx-toasts]')
  if (!box) return
  const el = document.createElement('div')
  el.className = 'lx-toast'
  el.innerHTML = `${icon ? badgeSvg(icon, 'lx-toast__icon') : ''}<span></span>`
  el.querySelector('span')!.textContent = text
  if (burst && motionOk()) {
    const b = document.createElement('i')
    b.className = 'lx-burst'
    b.setAttribute('aria-hidden', 'true')
    b.innerHTML = '<b></b>'.repeat(12)
    el.append(b)
  }
  box.append(el)
  window.setTimeout(() => el.remove(), 4000)
}

/** Fill every `[data-lx-gamebar]` on the page. */
export function render(): void {
  const d = gameData()
  if (!d) return
  const g = load().game
  const now = Date.now()
  const lvl = levelOf(g.xp, d.level_step)
  const mins = Math.floor((g.days[dayKey(now)]?.s ?? 0) / 60)
  const p = Math.min(1, mins / g.goal)
  document.querySelectorAll<HTMLElement>('[data-lx-gamebar]').forEach((bar) => {
    const set = (k: string, text: string) => {
      const el = bar.querySelector(`[data-g="${k}"]`)
      if (el) el.textContent = text
    }
    set('level', fmt(d.t.level, { n: num(lvl) }))
    set('name', levelName(d.levels, lvl))
    set('xp', fmt(d.t.xp, { n: num(g.xp) }))
    set('streak', num(currentStreak(g, now)))
    const ring = bar.querySelector<SVGCircleElement>('[data-g="ring"]')
    ring?.style.setProperty('stroke-dashoffset', String(100 - 100 * p))
    bar.title = [
      fmt(d.t.streak, { n: num(currentStreak(g, now)) }),
      fmt(d.t.goal, { a: num(mins), b: num(g.goal) }),
    ].join(' · ')
    bar.classList.toggle('is-goal', p >= 1)
    bar.hidden = false
  })
}

/** Pay XP for progress made before the game existed (runs once). */
function backfill(d: GameData): void {
  const store = load()
  const g = store.game
  if (g.ledger.backfill) return
  g.ledger.backfill = true
  let xp = 0
  const pay = (key: string, n: number) => {
    if (!g.ledger[key]) {
      g.ledger[key] = true
      xp += n
    }
  }
  for (const [key, l] of Object.entries(store.lessons)) {
    l.seen.forEach((i) => pay(`step:${key}:${i}`, d.rules.step))
    if (l.done) pay(`lesson:${key}`, d.rules.lesson)
    for (const [id, q] of Object.entries(l.quiz))
      if (q.ok)
        pay(
          `quiz:${key}:${id}`,
          q.tries === 1 ? d.rules.quiz_first : d.rules.quiz_later,
        )
  }
  g.xp += xp
}

let started = false

export function startGame(): void {
  const d = gameData()
  if (started || !d) return
  started = true
  const store = load()
  const g = store.game
  const r = d.rules
  const ctx: BadgeContext = { course: d.course, chapters: d.chapters }
  backfill(d)

  const settle = (now: number, gained = 0, lessonDone = false) => {
    const before = levelOf(g.xp - gained, d.level_step)
    touchStreak(g, now)
    const fresh: BadgeDef[] = checkBadges(store, d.badges, ctx, now)
    const day = dayKey(now)
    const goalHit =
      (g.days[day]?.s ?? 0) >= g.goal * 60 && !g.ledger[`goalday:${day}`]
    if (goalHit) g.ledger[`goalday:${day}`] = true
    save()
    render()
    if (lessonDone && gained)
      toast(fmt(d.celebrations.lesson, { xp: num(gained) }), 'book', true)
    const after = levelOf(g.xp, d.level_step)
    if (after > before)
      toast(
        fmt(d.celebrations.level, {
          n: num(after),
          name: levelName(d.levels, after),
        }),
        'crown',
        true,
      )
    fresh.forEach((b) =>
      toast(fmt(d.celebrations.badge, { title: b.title }), b.icon, true),
    )
    if (goalHit) toast(d.celebrations.goal, 'target')
    emit('game-changed', {} as never)
  }

  on('step-seen', (e) => {
    const now = Date.now()
    addTime(g, now)
    settle(now, award(g, `step:${e.lesson}:${e.step}`, r.step, now))
  })
  on('lesson-done', (e) => {
    const now = Date.now()
    addTime(g, now)
    const paid = award(g, `lesson:${e.lesson}`, r.lesson, now)
    if (paid) today(g, now).l += 1
    settle(now, paid, true)
  })
  on('quiz-answered', (e) => {
    const now = Date.now()
    addTime(g, now)
    if (e.tries === 1) {
      g.run = e.ok ? g.run + 1 : 0
      g.bestRun = Math.max(g.bestRun, g.run)
    }
    let paid = 0
    if (e.ok) {
      const base = `${e.lesson}:${e.id}`
      paid += award(
        g,
        `quiz:${base}`,
        e.tries === 1 ? r.quiz_first : r.quiz_later,
        now,
      )
      if (e.exercise) paid += award(g, `ex:${base}`, r.exercise, now)
      if (e.type === 'spot') award(g, `spot:${base}`, 0, now)
    }
    settle(now, paid)
  })
  on('predict-answered', (e) => {
    const now = Date.now()
    addTime(g, now)
    settle(now, award(g, `predict:${e.lesson}:${e.id}`, r.predict, now))
  })
  on('widget-goal', (e) => {
    const now = Date.now()
    addTime(g, now)
    settle(now, award(g, `goal:${e.lesson}:${e.id}`, r.goal, now))
  })
  on('card-reviewed', (e) => {
    const now = Date.now()
    addTime(g, now)
    g.cards += 1
    today(g, now).c += 1
    settle(now, award(g, `card:${e.id}:${dayKey(now)}`, r.card, now))
  })
  on('exam-finished', () => settle(Date.now()))

  settle(Date.now())
}
