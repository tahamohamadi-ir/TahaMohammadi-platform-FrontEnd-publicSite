/** Card review page (Learning v2 P5-06): one due card at a time, Leitner grading. */
import { emit } from './events'
import { load, save } from './progress'
import { fmt, num, strings } from './reader-strings'
import { daysUntil, dueIds, schedule, type Grade } from './review-model'

export function mountReview(root: HTMLElement): void {
  const t = strings()
  const course = root.dataset.course ?? ''
  const stage = root.querySelector<HTMLElement>('[data-review-stage]')!
  const stats = root.querySelector<HTMLElement>('[data-review-stats]')!
  const pool = new Map(
    [
      ...root.querySelectorAll<HTMLElement>('[data-review-pool] [data-card]'),
    ].map((el) => [el.dataset.card ?? '', el]),
  )
  const known = new Set(pool.keys())
  const store = load()

  const render = () => {
    const now = Date.now()
    const deck = Object.keys(store.cards).filter((id) => known.has(id))
    const due = dueIds(store.cards, known, now)
    stats.textContent = deck.length
      ? `${fmt(t.reviewDeck, { n: num(deck.length) })} · ${
          due.length ? fmt(t.reviewDue, { n: num(due.length) }) : t.reviewNone
        }`
      : t.reviewEmpty
    stage.replaceChildren()
    if (!due.length) {
      const next = deck
        .map((id) => store.cards[id].due)
        .sort((a, b) => a - b)[0]
      if (next) {
        const d = daysUntil(next, now)
        const p = document.createElement('p')
        p.className = 'lx-label'
        p.textContent = fmt(t.reviewNext, {
          d: d ? fmt(t.reviewDays, { n: num(d) }) : t.reviewToday,
        })
        stage.append(p)
      }
      return
    }
    const id = due[0]
    const card = pool.get(id)!.cloneNode(true) as HTMLElement
    const answer = card.querySelector<HTMLElement>('[data-answer]')!
    const box = document.createElement('p')
    box.className = 'lx-label'
    box.textContent = fmt(t.reviewBox, { n: num(store.cards[id].box || 1) })
    card.prepend(box)
    const actions = document.createElement('div')
    actions.className = 'lx-review__grade'
    const show = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'lx-btn lx-btn--primary',
      textContent: t.reviewShow,
    })
    show.onclick = () => {
      answer.hidden = false
      show.remove()
      ;(
        [
          [0, t.reviewAgain],
          [1, t.reviewHard],
          [2, t.reviewGood],
        ] as [Grade, string][]
      ).forEach(([grade, label]) => {
        const b = Object.assign(document.createElement('button'), {
          type: 'button',
          className: grade === 2 ? 'lx-btn lx-btn--primary' : 'lx-btn',
          textContent: label,
        })
        b.onclick = () => {
          const before = store.cards[id]
          store.cards[id] = schedule(before, grade, Date.now())
          save()
          emit('card-reviewed', {
            id,
            grade,
            onTime: daysUntil(before.due, Date.now()) === 0,
          })
          render()
        }
        actions.append(b)
      })
      actions.querySelector('button')?.focus()
    }
    actions.append(show)
    card.append(actions)
    stage.append(card)
  }

  root.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((b) =>
    b.addEventListener('click', () => {
      const onlyDone = b.dataset.add === 'done'
      for (const [id, el] of pool) {
        if (store.cards[id]) continue
        if (onlyDone && !store.lessons[`${course}/${el.dataset.lesson}`]?.done)
          continue
        store.cards[id] = { box: 1, due: Date.now() }
      }
      save()
      render()
    }),
  )
  render()
}
