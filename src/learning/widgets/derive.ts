/** <lx-derive>: a derivation revealed line by line (Learning v2 P3-08). */
import { strings } from '../reader-strings'

class LxDerive extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    const steps = [...this.querySelectorAll<HTMLElement>('.lx-derive__step')]
    const ctl = this.querySelector<HTMLElement>('.lx-derive__ctl')
    if (steps.length < 2 || !ctl) return
    const t = strings()
    const next = ctl.querySelector<HTMLButtonElement>('[data-next]')!
    const all = ctl.querySelector<HTMLButtonElement>('[data-all]')!
    const restart = ctl.querySelector<HTMLButtonElement>('[data-restart]')!
    const count = ctl.querySelector<HTMLElement>('.lx-derive__count')!
    let shown = 1
    const render = () => {
      steps.forEach((s, i) => {
        s.hidden = i >= shown
        s.classList.toggle('is-new', i === shown - 1)
      })
      next.disabled = all.disabled = shown >= steps.length
      count.textContent = `${shown} / ${steps.length}`
    }
    next.onclick = () => {
      shown = Math.min(steps.length, shown + 1)
      render()
    }
    all.onclick = () => {
      shown = steps.length
      render()
    }
    restart.onclick = () => {
      shown = 1
      render()
      next.focus()
    }
    ctl.hidden = false
    this.classList.add('is-live')
    render()
    void t
  }
}

if (!customElements.get('lx-derive'))
  customElements.define('lx-derive', LxDerive)
