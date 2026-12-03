/** <lx-hotspot>: tap the right region of a figure (Learning v2 P6-05). */
import { emit, lessonKey } from '../events'
import { lesson as lessonProgress, save } from '../progress'
import { strings } from '../reader-strings'
import { inside } from './hotspot-model'

class LxHotspot extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: { id: string; answer: string[]; tags: string[] }
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const fig = this.querySelector<HTMLElement>('.lx-hs__fig')!
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const regions = [
      ...fig.querySelectorAll<SVGPolygonElement>('polygon[data-region]'),
    ].map((el) => ({
      el,
      id: el.dataset.region ?? '',
      pts: (el.getAttribute('points') ?? '')
        .trim()
        .split(/\s+/)
        .map((p) => p.split(',').map(Number) as [number, number]),
    }))
    let tries = 0
    let done = false
    fig.classList.add('is-live')
    status.textContent = t.hsPick
    fig.tabIndex = -1
    fig.addEventListener('click', (e) => {
      if (done) return
      const r = fig.getBoundingClientRect()
      const x = ((e.clientX - r.left) / r.width) * 100
      const y = ((e.clientY - r.top) / r.height) * 100
      const hit = regions.find((g) => inside(x, y, g.pts))
      tries++
      const ok = !!hit && cfg.answer.includes(hit.id)
      regions.forEach((g) => g.el.classList.remove('is-bad'))
      if (hit && !ok) hit.el.classList.add('is-bad')
      this.mark(x, y, ok)
      if (ok) {
        done = true
        regions
          .filter((g) => cfg.answer.includes(g.id))
          .forEach((g) => g.el.classList.add('is-ok'))
        status.textContent = t.hsRight
        status.classList.add('is-ok')
        this.querySelector<HTMLDetailsElement>('.lx-hs__answer')!.open = true
      } else status.textContent = t.hsWrong
      const key = lessonKey(this)
      emit(
        'quiz-answered',
        { lesson: key, id: cfg.id, ok, tries, type: 'hotspot', tags: cfg.tags },
        this,
      )
      if (key) {
        const p = lessonProgress(key)
        p.quiz[cfg.id] = {
          ok,
          tries: (p.quiz[cfg.id]?.tries ?? 0) + 1,
          at: Date.now(),
        }
        save()
      }
    })
  }

  private mark(x: number, y: number, ok: boolean): void {
    const fig = this.querySelector<HTMLElement>('.lx-hs__fig')!
    fig.querySelector('.lx-hs__tap')?.remove()
    const dot = document.createElement('i')
    dot.className = `lx-hs__tap${ok ? ' is-ok' : ''}`
    dot.style.left = `${x}%`
    dot.style.top = `${y}%`
    fig.append(dot)
  }
}

if (!customElements.get('lx-hotspot'))
  customElements.define('lx-hotspot', LxHotspot)
