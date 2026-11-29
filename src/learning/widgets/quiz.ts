/** <lx-quiz>: checks an answer in place; numeric answers can be drawn on a stage. */
import { lesson as lessonProgress, save } from '../progress'
import { fmt, strings } from '../reader-strings'

interface QuizConfig {
  type: string
  answer: unknown
  tol: number
  drawOn: string
  explain: string
  hint: string
}

const DIGITS = /[۰-۹٠-٩]/g

export function parseNumber(raw: string): number {
  const s = raw
    .trim()
    .replace(DIGITS, (d) =>
      String(
        '۰۱۲۳۴۵۶۷۸۹'.indexOf(d) >= 0
          ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)
          : '٠١٢٣٤٥٦٧٨٩'.indexOf(d),
      ),
    )
    .replace(/[−–]/g, '-')
    .replace('٫', '.')
    .replace(/\s+/g, '')
  if (!s) return NaN
  if (s.includes('/')) {
    const [a, b] = s.split('/').map(Number)
    return b ? a / b : NaN
  }
  return Number(s)
}

export function isCorrect(
  cfg: Pick<QuizConfig, 'type' | 'answer' | 'tol'>,
  given: (number | string)[],
): boolean {
  const answer = Array.isArray(cfg.answer) ? cfg.answer.flat() : [cfg.answer]
  if (cfg.type === 'multi') {
    const want = answer.map(Number).sort().join(',')
    return given.map(Number).sort().join(',') === want
  }
  if (cfg.type === 'mcq' || cfg.type === 'tf') {
    const want =
      cfg.type === 'tf' && typeof answer[0] === 'boolean'
        ? answer[0]
          ? 0
          : 1
        : Number(answer[0])
    return Number(given[0]) === want
  }
  return (
    answer.length === given.length &&
    answer.every(
      (a, i) => Math.abs(Number(a) - Number(given[i])) <= (cfg.tol || 1e-9),
    )
  )
}

class LxQuiz extends HTMLElement {
  private tries = 0

  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: QuizConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '{}',
      ) as QuizConfig
    } catch {
      return
    }
    const t = strings()
    const row = this.querySelector<HTMLElement>('.lx-quiz__row')
    if (row) row.hidden = false
    const fb = this.querySelector<HTMLElement>('.lx-feedback')!
    const hint = this.querySelector<HTMLElement>('.lx-quiz__hint')
    const inputs = [
      ...this.querySelectorAll<HTMLInputElement>('.lx-fields input'),
    ]
    const lessonEl = this.closest<HTMLElement>('[data-lx-lesson]')
    const key = lessonEl
      ? `${lessonEl.dataset.course}/${lessonEl.dataset.lesson}`
      : ''

    const check = () => {
      let given: (number | string)[]
      if (cfg.type === 'mcq' || cfg.type === 'tf' || cfg.type === 'multi') {
        given = [
          ...this.querySelectorAll<HTMLInputElement>(
            '.lx-choices input:checked',
          ),
        ].map((i) => i.value)
        if (!given.length) return this.say(fb, t.pick, false)
      } else if (cfg.type === 'text') {
        this.classList.add('is-tried')
        this.querySelector<HTMLDetailsElement>('.lx-reveal')?.setAttribute(
          'open',
          '',
        )
        return
      } else {
        given = inputs.map((i) => parseNumber(i.value))
        if (given.some((n) => Number.isNaN(n)))
          return this.say(fb, t.needNumbers, false)
      }
      const ok = isCorrect(cfg, given)
      this.tries += 1
      this.classList.add('is-tried')
      if (cfg.drawOn) {
        const stage = document.getElementById(cfg.drawOn) as
          (HTMLElement & { setCoefficients?: (c: number[]) => string }) | null
        const landed = stage?.setCoefficients?.(given as number[])
        if (!ok && landed)
          return this.say(
            fb,
            `${t.incorrect} ${fmt(t.landsAt, { p: landed })}`,
            false,
            this.tries >= 2 ? hint : null,
          )
      }
      if (ok) this.say(fb, `${t.correct} ${cfg.explain}`, true)
      else this.say(fb, t.incorrect, false, this.tries >= 2 ? hint : null)
      if (key) {
        const p = lessonProgress(key)
        const id = this.id.replace(/^lx-/, '')
        p.quiz[id] = { ok, tries: (p.quiz[id]?.tries ?? 0) + 1, at: Date.now() }
        save()
      }
    }
    this.querySelector<HTMLButtonElement>('[data-check]')?.addEventListener(
      'click',
      check,
    )
    inputs.forEach((i) =>
      i.addEventListener('keydown', (e) => e.key === 'Enter' && check()),
    )
  }

  private say(
    el: HTMLElement,
    html: string,
    ok: boolean,
    hint: HTMLElement | null = null,
  ): void {
    el.className = `lx-feedback ${ok ? 'is-ok' : 'is-no'}`
    el.innerHTML = html
    if (hint) hint.hidden = false
  }
}

if (!customElements.get('lx-quiz')) customElements.define('lx-quiz', LxQuiz)
