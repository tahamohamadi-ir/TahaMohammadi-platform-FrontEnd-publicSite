/**
 * Learning interface text from the CMS (Learning v2 B2-01 / P2-03).
 * `strings.ts` holds the defaults; the owner can override any of them in the
 * admin under managed copy as `learning.<key>`. The first call per locale
 * fetches the published copy once and overlays it on the shared defaults, so
 * every later reader of `learningStrings` (the LMD compiler included) sees
 * the same text. A failed fetch keeps the defaults.
 */
import type { Locale } from '../navigation'
import { getManagedCopy } from '../site-settings-content'
import { learningStrings, type LearningStrings } from './strings'

const PREFIX = 'learning.'
const loaded = new Map<Locale, Promise<void>>()

/** Overlay CMS values on `strings`; only known keys with non-empty text. */
export function applyLearningCopy(
  strings: LearningStrings,
  copy: Record<string, unknown>,
): number {
  const target = strings as Record<string, string>
  let n = 0
  for (const [k, v] of Object.entries(copy)) {
    if (!k.startsWith(PREFIX)) continue
    const key = k.slice(PREFIX.length)
    if (key in target && typeof v === 'string' && v.trim()) {
      target[key] = v
      n += 1
    }
  }
  return n
}

export async function learningCopy(locale: Locale): Promise<LearningStrings> {
  if (!loaded.has(locale))
    loaded.set(
      locale,
      getManagedCopy(locale)
        .then((copy) => void applyLearningCopy(learningStrings[locale], copy))
        .catch(() => undefined),
    )
  await loaded.get(locale)
  return learningStrings[locale]
}
