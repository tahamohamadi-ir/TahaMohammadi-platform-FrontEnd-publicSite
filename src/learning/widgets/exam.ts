/**
 * <lx-exam>: chapter exam summary (Learning v2 P5-02). Scores first answers
 * from the progress store, draws the result chart and offers the chapter's
 * cards for review. The timer is soft: it only shows elapsed time.
 */
import { normalizeChart, renderChartSvg } from '../../lib/learning/chart'
import { emit, on } from '../events'
import { lesson as lessonProgress, load, save } from '../progress'
import { fmt, num, strings } from '../reader-strings'

interface ExamConfig {
  chapter: string
  minutes: number
  quizzes: { id: string; points: number; tags: string[] }[]
  cards: string[]
}

class LxExam extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: ExamConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '{}',
      ) as ExamConfig
    } catch {
      return
    }
    const root = this.closest<HTMLElement>('[data-lx-lesson]')
    if (!root || !cfg.quizzes?.length) return
    const key = `${root.dataset.course}/${root.dataset.lesson}`
    const examKey = `${root.dataset.course}/${cfg.chapter || root.dataset.lesson}`
    const t = strings()
    const ids = new Set(cfg.quizzes.map((q) => q.id))
    const max = cfg.quizzes.reduce((s, q) => s + q.points, 0)
    const status = this.querySelector<HTMLElement>('[data-exam-status]')!
    const timer = this.querySelector<HTMLElement>('[data-exam-timer]')!
    const result = this.querySelector<HTMLElement>('[data-exam-result]')!
    const started = Date.now()
    let finished = false

    const tick = () => {
      if (finished) return
      const s = Math.floor((Date.now() - started) / 1000)
      timer.textContent = fmt(t.examTimer, {
        t: `${num(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`,
      })
    }
    tick()
    const clock = window.setInterval(tick, 1000)

    const render = () => {
      const p = lessonProgress(key)
      const answered = cfg.quizzes.filter((q) => p.quiz[q.id])
      status.textContent = fmt(t.examProgress, {
        a: num(answered.length),
        n: num(cfg.quizzes.length),
      })
      if (answered.length < cfg.quizzes.length) {
        result.hidden = true
        return
      }
      const first = (id: string) =>
        Boolean(p.quiz[id]?.ok && p.quiz[id]?.tries === 1)
      const score = cfg.quizzes.reduce(
        (s, q) => s + (first(q.id) ? q.points : 0),
        0,
      )
      const byTag: Record<string, [number, number]> = {}
      for (const q of cfg.quizzes)
        for (const tag of q.tags.length ? q.tags : ['—']) {
          byTag[tag] ??= [0, 0]
          byTag[tag][0] += first(q.id) ? q.points : 0
          byTag[tag][1] += q.points
        }
      const tags = Object.keys(byTag)
      const perTag = tags.length >= 2 && tags.length <= 8
      const chart = normalizeChart(
        perTag
          ? {
              kind: 'hbar',
              x: tags,
              series: [
                {
                  name: '%',
                  values: tags.map((k) =>
                    Math.round((100 * byTag[k][0]) / byTag[k][1]),
                  ),
                },
              ],
              y: { min: 0, max: 100, unit: '%' },
              alt: t.examByTag,
            }
          : {
              kind: 'bar',
              x: cfg.quizzes.map((_, i) => num(i + 1)),
              series: [
                {
                  name: '%',
                  values: cfg.quizzes.map((q) => (first(q.id) ? 100 : 0)),
                },
              ],
              y: { min: 0, max: 100, unit: '%' },
              alt: t.examByQuestion,
            },
      )
      const missed = cfg.quizzes
        .map((q, i) => ({ q, i }))
        .filter(({ q }) => !first(q.id))
      result.innerHTML =
        `<p class="lx-exam__score">${fmt(t.examScore, { s: num(score), m: num(max) })}</p>` +
        `<figure class="lx-chart"><figcaption>${perTag ? t.examByTag : t.examByQuestion}</figcaption>${renderChartSvg(chart)}</figure>` +
        (missed.length
          ? `<h3 class="lx-cards__title">${t.examMissed}</h3><ul class="lx-exam__missed">${missed
              .map(
                ({ q, i }) =>
                  `<li><a href="#lx-${q.id}">${fmt(t.examQuestion, { n: num(i + 1) })}</a></li>`,
              )
              .join('')}</ul>`
          : `<p>${t.examAllRight}</p>`) +
        `<div class="lx-exam__actions">` +
        (cfg.cards.length
          ? `<button type="button" class="lx-btn lx-btn--primary" data-exam-cards>${t.examAddCards}</button>`
          : '') +
        `<button type="button" class="lx-btn" data-exam-retry>${t.examRetry}</button></div>` +
        `<p class="lx-label" data-exam-note aria-live="polite"></p>`
      result.hidden = false
      if (!finished) {
        finished = true
        window.clearInterval(clock)
        const store = load()
        store.exams[examKey] = [
          ...(store.exams[examKey] ?? []),
          { score, max, at: Date.now(), byTag },
        ].slice(-20)
        save()
        emit('exam-finished', { chapter: cfg.chapter, score, max, byTag }, this)
      }
    }

    this.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button')
      if (!btn) return
      if (btn.hasAttribute('data-exam-cards')) {
        const store = load()
        let added = 0
        for (const id of cfg.cards)
          if (!store.cards[id]) {
            store.cards[id] = { box: 1, due: Date.now() }
            added += 1
          }
        save()
        const note = this.querySelector<HTMLElement>('[data-exam-note]')
        if (note) note.textContent = fmt(t.examCardsAdded, { n: num(added) })
      }
      if (btn.hasAttribute('data-exam-retry')) {
        const p = lessonProgress(key)
        for (const id of ids) delete p.quiz[id]
        save()
        location.reload()
      }
    })

    on('quiz-answered', (d) => {
      if (d.lesson === key && ids.has(d.id)) queueMicrotask(render)
    })
    render()
  }
}

if (!customElements.get('lx-exam')) customElements.define('lx-exam', LxExam)
