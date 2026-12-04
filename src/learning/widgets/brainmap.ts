/** <lx-brainmap>: explore a brain atlas or find regions in it (Learning v2 P6-07). */
import { emit, lessonKey } from '../events'
import { lesson as lessonProgress, save } from '../progress'
import { fmt, num, strings } from '../reader-strings'

interface Data {
  id: string
  mode: 'explore' | 'quiz'
  answers: string[][]
  tags: string[]
}

class LxBrainmap extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: Data
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const regions = [
      ...this.querySelectorAll<SVGGElement>('.lx-bm__fig g[data-region]'),
    ]
    this.classList.add('is-live')
    for (const g of regions) {
      g.setAttribute('tabindex', '0')
      g.setAttribute('role', 'button')
      const name =
        g.querySelector('title')?.textContent ||
        g.querySelector('text')?.textContent ||
        ''
      if (name) g.setAttribute('aria-label', name)
    }
    const pick = (handler: (g: SVGGElement) => void) => {
      for (const g of regions) {
        g.addEventListener('click', () => handler(g))
        g.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          handler(g)
        })
      }
    }

    if (cfg.mode === 'explore') {
      status.textContent = t.bmPick
      const notes = [
        ...this.querySelectorAll<HTMLElement>('.lx-bm__note[data-note]'),
      ]
      pick((g) => {
        const id = g.dataset.region
        regions.forEach((r) => r.classList.toggle('is-on', r === g))
        notes.forEach((n) => n.classList.toggle('is-on', n.dataset.note === id))
        status.textContent = ''
      })
      return
    }

    const items = [...this.querySelectorAll<HTMLLIElement>('.lx-bm__qs > li')]
    let n = 0
    let tries = 0
    let done = false
    const show = () => {
      items.forEach((li, i) => li.classList.toggle('is-on', i === n))
      status.textContent = fmt(t.bmStep, {
        n: num(n + 1),
        m: num(items.length),
      })
      status.classList.remove('is-ok')
    }
    show()
    pick((g) => {
      if (done) return
      const id = g.dataset.region ?? ''
      const want = cfg.answers[n] ?? []
      tries++
      regions.forEach((r) => r.classList.remove('is-bad'))
      if (!want.includes(id)) {
        g.classList.add('is-bad')
        status.textContent = t.bmWrong
        this.record(false, tries, cfg)
        return
      }
      regions
        .filter((r) => want.includes(r.dataset.region ?? ''))
        .forEach((r) => r.classList.add('is-ok', 'is-named'))
      const li = items[n]
      li.classList.add('is-done')
      li.querySelector<HTMLDetailsElement>('details')!.open = true
      n++
      if (n < items.length) {
        show()
        status.textContent = `${t.bmRight} ${fmt(t.bmStep, { n: num(n + 1), m: num(items.length) })}`
        return
      }
      done = true
      items.forEach((x) => x.classList.add('is-on'))
      status.textContent = t.bmDone
      status.classList.add('is-ok')
      this.record(true, tries, cfg)
    })
  }

  private record(ok: boolean, tries: number, cfg: Data): void {
    const key = lessonKey(this)
    emit(
      'quiz-answered',
      { lesson: key, id: cfg.id, ok, tries, type: 'brainmap', tags: cfg.tags },
      this,
    )
    if (!key) return
    const p = lessonProgress(key)
    p.quiz[cfg.id] = {
      ok,
      tries: (p.quiz[cfg.id]?.tries ?? 0) + 1,
      at: Date.now(),
    }
    save()
  }
}

if (!customElements.get('lx-brainmap'))
  customElements.define('lx-brainmap', LxBrainmap)
