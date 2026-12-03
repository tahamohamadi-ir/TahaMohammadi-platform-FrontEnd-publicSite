/** <lx-cofactor>: choose the expansion line and see every term (P6-02). */
import { num, strings } from '../reader-strings'
import { expansionHtml, parseLine, type CofactorConfig } from './cofactor-model'

class LxCofactor extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: CofactorConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const pick = this.querySelector<HTMLElement>('.lx-cof__pick')!
    const body = this.querySelector<HTMLElement>('.lx-cof__body')!
    pick.hidden = false
    pick.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>(
        'button[data-line]',
      )
      if (!b) return
      const line = parseLine(b.dataset.line, cfg.matrix.length)
      if (!line) return
      pick
        .querySelectorAll('button[data-line]')
        .forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      body.innerHTML = expansionHtml(cfg, line, t, num)
    })
  }
}

if (!customElements.get('lx-cofactor'))
  customElements.define('lx-cofactor', LxCofactor)
