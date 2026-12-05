import { describe, expect, it } from 'vitest'
import {
  addTime,
  award,
  checkBadges,
  currentStreak,
  dayKey,
  lessonState,
  levelName,
  levelOf,
  shiftDay,
  touchStreak,
  weekKey,
  type BadgeDef,
} from './game-model'
import { empty, merge, normalize } from './progress'

const at = (y: number, m: number, d: number, h = 10) =>
  new Date(y, m - 1, d, h).getTime()

describe('days and levels', () => {
  it('builds local day and week keys', () => {
    expect(dayKey(at(2026, 12, 3))).toBe('2026-12-03')
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30')
    expect(weekKey('2026-12-03')).toBe('2026-11-30') // Thursday -> Monday
    expect(weekKey('2026-11-30')).toBe('2026-11-30')
  })
  it('computes levels and clamps the name', () => {
    expect(levelOf(0, 100)).toBe(1)
    expect(levelOf(250, 100)).toBe(3)
    expect(levelName(['a', 'b'], 5)).toBe('b')
  })
})

describe('xp and time', () => {
  it('pays each key once', () => {
    const g = empty().game
    const now = at(2026, 12, 3)
    expect(award(g, 'quiz:c/l:q1', 10, now)).toBe(10)
    expect(award(g, 'quiz:c/l:q1', 10, now)).toBe(0)
    expect(g.xp).toBe(10)
    expect(g.days['2026-12-03'].xp).toBe(10)
  })
  it('caps idle gaps at two minutes', () => {
    const g = empty().game
    const t = at(2026, 12, 3)
    addTime(g, t)
    addTime(g, t + 30_000)
    addTime(g, t + 30_000 + 3_600_000)
    expect(g.days['2026-12-03'].s).toBe(30 + 120)
  })
})

describe('streak', () => {
  const activeOn = (g: ReturnType<typeof empty>['game'], t: number) => {
    g.days[dayKey(t)] = { s: 0, xp: 0, l: 1, c: 0 }
    return touchStreak(g, t)
  }
  it('grows on consecutive days and uses one freeze a week', () => {
    const g = empty().game
    expect(activeOn(g, at(2026, 11, 30))).toBe(true)
    expect(activeOn(g, at(2026, 12, 1))).toBe(true)
    expect(g.streak.current).toBe(2)
    expect(activeOn(g, at(2026, 12, 1, 18))).toBe(false)
    // skip Dec 2: the weekly freeze keeps it
    activeOn(g, at(2026, 12, 3))
    expect(g.streak.current).toBe(3)
    expect(g.streak.freezeWeek).toBe('2026-11-30')
    // skip Dec 4 in the same week: breaks
    activeOn(g, at(2026, 12, 5))
    expect(g.streak.current).toBe(1)
    expect(g.streak.best).toBe(3)
  })
  it('needs an active day', () => {
    const g = empty().game
    g.days['2026-12-03'] = { s: 300, xp: 0, l: 0, c: 4 }
    expect(touchStreak(g, at(2026, 12, 3))).toBe(false)
    g.days['2026-12-03'].s = 600
    expect(touchStreak(g, at(2026, 12, 3))).toBe(true)
  })
  it('lapses for display after a missed day without freeze', () => {
    const g = empty().game
    g.streak = {
      current: 4,
      best: 4,
      last: '2026-12-01',
      freezeWeek: '2026-11-30',
    }
    expect(currentStreak(g, at(2026, 12, 2))).toBe(4)
    expect(currentStreak(g, at(2026, 12, 3))).toBe(0)
  })
})

describe('badges', () => {
  const def = (slug: string, rule: BadgeDef['rule']): BadgeDef => ({
    slug,
    title: slug,
    description: '',
    icon: 'star',
    rule,
  })
  it('unlocks once and skips rules without data', () => {
    const s = empty()
    const now = at(2026, 12, 3)
    s.lessons['c/a'] = {
      seen: [],
      done: true,
      quiz: { q1: { ok: true, tries: 1, at: 0 } },
    }
    s.exams['c/ch3'] = [{ at: 1, score: 9, max: 10, byTag: {} }]
    s.game.ledger['spot:c/a:q2'] = true
    const defs = [
      def('first', { type: 'lessons_done', n: 1 }),
      def('two', { type: 'lessons_done', n: 2 }),
      def('ace', { type: 'exam_score', min: 80, chapter: 'ch3' }),
      def('ace4', { type: 'exam_score', min: 80, chapter: 'ch4' }),
      def('spot', { type: 'spot_correct', n: 1 }),
      def('master', { type: 'chapter_mastered', chapter: 'ch1' }),
    ]
    expect(checkBadges(s, defs, {}, now).map((b) => b.slug)).toEqual([
      'first',
      'ace',
      'spot',
    ])
    expect(checkBadges(s, defs, {}, now)).toEqual([])
    const ctx = { course: 'c', chapters: { ch1: { a: ['q1'] } } }
    expect(checkBadges(s, defs, ctx, now).map((b) => b.slug)).toEqual([
      'master',
    ])
  })
})

describe('course map state', () => {
  it('derives node states', () => {
    const s = empty()
    expect(lessonState(s, 'c', 'b', ['q'], ['a'])).toBe('locked')
    expect(lessonState(s, 'c', 'a', ['q'], [])).toBe('todo')
    s.lessons['c/a'] = { seen: [0], done: false, quiz: {} }
    expect(lessonState(s, 'c', 'a', ['q'], [])).toBe('doing')
    s.lessons['c/a'].done = true
    s.lessons['c/a'].quiz.q = { ok: true, tries: 2, at: 0 }
    expect(lessonState(s, 'c', 'a', ['q'], [])).toBe('done')
    s.lessons['c/a'].quiz.q.tries = 1
    expect(lessonState(s, 'c', 'a', ['q'], [])).toBe('mastered')
  })
})

describe('store v2', () => {
  it('migrates v1 and rejects junk', () => {
    const v1 = {
      v: 1,
      prefs: { mode: 'full' },
      lessons: { 'c/a': { seen: [0, 1], done: true, quiz: {} } },
      cards: { k: { box: 2, due: 5 } },
      exams: { 'c/ch3': { score: 3, max: 4, at: 7 } },
    }
    const s = normalize(v1)!
    expect(s.v).toBe(2)
    expect(s.lessons['c/a'].done).toBe(true)
    expect(s.exams['c/ch3']).toEqual([{ score: 3, max: 4, at: 7, byTag: {} }])
    expect(s.game.goal).toBe(10)
    expect(normalize({ v: 9 })).toBeNull()
    expect(normalize('x')).toBeNull()
    expect(
      normalize({ v: 2, lessons: { x: 5 }, game: { xp: -3, goal: 7 } })!.game,
    ).toMatchObject({
      xp: 0,
      goal: 10,
    })
  })
  it('merges keeping the most progress', () => {
    const a = empty()
    const b = empty()
    a.game.xp = 50
    b.game.xp = 80
    a.game.badges.first = 10
    b.game.badges.first = 5
    b.game.badges.ace = 9
    a.lessons['c/a'] = {
      seen: [0],
      done: false,
      quiz: { q: { ok: false, tries: 2, at: 1 } },
    }
    b.lessons['c/a'] = {
      seen: [1],
      done: true,
      quiz: { q: { ok: true, tries: 1, at: 2 } },
    }
    a.cards.k = { box: 3, due: 1 }
    b.cards.k = { box: 1, due: 9 }
    const m = merge(a, b)
    expect(m.game.xp).toBe(80)
    expect(m.game.badges).toEqual({ first: 5, ace: 9 })
    expect(m.lessons['c/a']).toMatchObject({ seen: [0, 1], done: true })
    expect(m.lessons['c/a'].quiz.q.ok).toBe(true)
    expect(m.cards.k.box).toBe(3)
  })
})
