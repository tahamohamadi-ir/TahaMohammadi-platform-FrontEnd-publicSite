/**
 * Learning game settings, read once per build from `GET /api/learning/game/{locale}`
 * (Learning v2 B4-01). Falls back to built-in defaults when the API has no answer,
 * so a lesson never fails to build because of the game.
 */
import type { Locale } from '../navigation'
import { publicFetch } from '../api/public-fetch'
import type { GameConfig } from '../../learning/game-model'

const RULES = {
  step: 2,
  quiz_first: 10,
  quiz_later: 4,
  exercise: 5,
  predict: 3,
  goal: 15,
  lesson: 30,
  card: 1,
}

const DEFAULTS: Record<Locale, GameConfig> = {
  fa: {
    rules: RULES,
    level_step: 100,
    levels: [
      'اسکالر',
      'بردار',
      'ترکیب خطی',
      'پایه',
      'ماتریس',
      'دترمینان',
      'فضای برداری',
      'بردار ویژه',
      'متعامد',
      'طیف',
    ],
    celebrations: {
      lesson: 'درس تمام شد! +{xp} XP',
      badge: 'نشان تازه: {title}',
      level: 'سطح {n}: {name}',
      goal: 'هدف امروز کامل شد!',
    },
    badges: [],
  },
  en: {
    rules: RULES,
    level_step: 100,
    levels: [
      'Scalar',
      'Vector',
      'Linear combination',
      'Basis',
      'Matrix',
      'Determinant',
      'Vector space',
      'Eigenvector',
      'Orthogonal',
      'Spectrum',
    ],
    celebrations: {
      lesson: 'Lesson complete! +{xp} XP',
      badge: 'New badge: {title}',
      level: 'Level {n}: {name}',
      goal: "Today's goal is done!",
    },
    badges: [],
  },
}

const cache = new Map<Locale, Promise<GameConfig>>()

async function fetchConfig(locale: Locale): Promise<GameConfig> {
  const base = DEFAULTS[locale]
  try {
    const res = await publicFetch(`/api/learning/game/${locale}`)
    if (!res.ok) return base
    const body = (await res.json()) as Partial<GameConfig>
    return {
      rules: { ...base.rules, ...(body.rules ?? {}) },
      level_step: body.level_step || base.level_step,
      levels: body.levels?.length ? body.levels : base.levels,
      celebrations: { ...base.celebrations, ...(body.celebrations ?? {}) },
      badges: Array.isArray(body.badges) ? body.badges : [],
    }
  } catch {
    return base
  }
}

export function loadGameConfig(locale: Locale): Promise<GameConfig> {
  let p = cache.get(locale)
  if (!p) {
    p = fetchConfig(locale)
    cache.set(locale, p)
  }
  return p
}
