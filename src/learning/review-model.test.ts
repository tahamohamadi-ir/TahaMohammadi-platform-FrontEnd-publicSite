import { describe, expect, it } from 'vitest'
import { DAY, daysUntil, dueIds, schedule } from './review-model'

describe('leitner review', () => {
  const now = 1_000 * DAY
  it('moves a known card up a box and pushes it out', () => {
    expect(schedule({ box: 1, due: now }, 2, now)).toEqual({
      box: 2,
      due: now + DAY,
    })
    expect(schedule({ box: 5, due: now }, 2, now).box).toBe(5)
  })
  it('sends a forgotten card back to box 1, due now', () => {
    expect(schedule({ box: 4, due: now }, 0, now)).toEqual({ box: 1, due: now })
  })
  it('keeps the box on hard with at least a day', () => {
    expect(schedule({ box: 1, due: now }, 1, now)).toEqual({
      box: 1,
      due: now + DAY,
    })
    expect(schedule({ box: 3, due: now }, 1, now).due).toBe(now + 1.5 * DAY)
  })
  it('lists only known due cards, oldest first', () => {
    const deck = {
      a: { box: 1, due: now - 5 },
      b: { box: 1, due: now - 10 },
      c: { box: 2, due: now + DAY },
      z: { box: 1, due: 0 },
    }
    expect(dueIds(deck, new Set(['a', 'b', 'c']), now)).toEqual(['b', 'a'])
    expect(daysUntil(now + DAY + 1, now)).toBe(2)
  })
})
