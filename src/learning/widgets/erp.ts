/** <lx-erp>: averaging trials pulls an ERP out of the EEG (Learning v2 P6-07). */
import { fmt, num, strings } from '../reader-strings'
import { player } from './motion'
import { noiseLeft, renderErpSvg, trials, type ErpConfig } from './erp-model'

class LxErp extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: ErpConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const all = trials(cfg)
    const plot = this.querySelector<HTMLElement>('.lx-erp__plot')!
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const ctl = this.querySelector<HTMLElement>(':scope > .lx-params')
    const input = ctl?.querySelector<HTMLInputElement>('input[data-k="n"]')
    const out = ctl?.querySelector('output')
    let shown = 0
    const draw = (n: number) => {
      if (n === shown) return
      shown = n
      plot.innerHTML = renderErpSvg(cfg, all, n, { time: t.erpTime ?? '' })
      status.textContent = fmt(t.erpStatus, {
        n: num(n),
        p: num(noiseLeft(n)),
      })
      if (input) input.value = String(n)
      if (out) out.textContent = num(n)
    }
    if (ctl) {
      ctl.hidden = false
      input?.addEventListener('input', () => {
        p.pause()
        draw(Number(input.value))
      })
    }
    const slot = document.createElement('div')
    slot.className = 'lx-anim'
    plot.before(slot)
    // n grows geometrically, so the early, noisy averages get time too.
    const secs = 7
    const p = player(this, slot, {
      frame: (s) => {
        const u = Math.min(1, s / secs)
        draw(Math.max(1, Math.round(cfg.trials ** u)))
        return s < secs + 0.3
      },
      done: () => draw(cfg.trials),
    })
  }
}

if (!customElements.get('lx-erp')) customElements.define('lx-erp', LxErp)
