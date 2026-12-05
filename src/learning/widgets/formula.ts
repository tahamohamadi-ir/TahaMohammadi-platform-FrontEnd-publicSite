/** <lx-formula>: a formula whose `\var{…}` numbers follow page variables (P6-04). */
import { roundTo } from '../expr'
import { num } from '../reader-strings'
import { bindParams, getVars, onVars } from '../vars'

class LxFormula extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let data: { vars: string[] }
    try {
      data = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    bindParams(this, num)
    const show = (name: string) => {
      const v = getVars()[name]
      if (!Number.isFinite(v)) return
      this.querySelectorAll<HTMLElement>(`.lx-v-${CSS.escape(name)}`).forEach(
        (el) => {
          // Math keeps Latin digits, as KaTeX rendered them at build time.
          el.innerHTML = `<span class="mord">${String(roundTo(v, 2)).replace('-', '−')}</span>`
        },
      )
    }
    onVars(data.vars, show)
    data.vars.forEach(show)
  }
}

if (!customElements.get('lx-formula'))
  customElements.define('lx-formula', LxFormula)
