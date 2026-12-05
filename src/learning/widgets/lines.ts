/** <lx-lines>: two linear equations; the second one's slope and constant move. */
import { fmt, strings } from '../reader-strings'
import { num } from './vectors-model'
import {
  eqText,
  normalizeLines,
  renderLinesSvg,
  solveLines,
  type LinesConfig,
} from './lines-model'

export function caseText(t: Record<string, string>, cfg: LinesConfig): string {
  const r = solveLines(cfg.eqs)
  if (r.kind === 'one')
    return fmt(t.linesOne, { p: `(${num(r.x)}, ${num(r.y)})` })
  return r.kind === 'none' ? t.linesNone : t.linesMany
}

class LxLines extends HTMLElement {
  private cfg!: LinesConfig

  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    try {
      this.cfg = normalizeLines(
        JSON.parse(
          this.querySelector(':scope > script[type="application/json"]')
            ?.textContent ?? '{}',
        ),
      )
    } catch {
      return
    }
    const sliders = this.querySelector<HTMLElement>('.lx-vectors__sliders')
    if (sliders && this.cfg.edit) sliders.hidden = false
    this.querySelectorAll<HTMLInputElement>('.lx-slider input').forEach(
      (input) =>
        input.addEventListener('input', () => {
          const k = input.dataset.k === 'c' ? 2 : 0
          this.cfg.eqs[1][k] = Number(input.value)
          this.paint()
        }),
    )
    this.paint()
  }

  private paint(): void {
    const t = strings()
    const [e1, e2] = this.cfg.eqs
    this.querySelector('.lx-vectors__plane')!.innerHTML = renderLinesSvg(
      this.cfg,
      `${eqText(e1)}; ${eqText(e2)}`,
    )
    this.querySelectorAll<HTMLInputElement>('.lx-slider input').forEach(
      (input) => {
        const v = input.dataset.k === 'c' ? e2[2] : e2[0]
        input.value = String(v)
        const out = input.parentElement?.querySelector('output')
        if (out) out.textContent = num(v)
      },
    )
    this.querySelector('.lx-readout')!.innerHTML =
      `<span class="lx-l-key one"></span>${eqText(e1)}&nbsp;&nbsp;<span class="lx-l-key two"></span>${eqText(e2)}`
    const status = this.querySelector<HTMLElement>('.lx-status')!
    const kind = solveLines(this.cfg.eqs).kind
    status.className = `lx-status${kind === 'one' ? ' is-ok' : kind === 'none' ? ' is-off' : ''}`
    status.textContent = caseText(t, this.cfg)
  }
}

if (!customElements.get('lx-lines')) customElements.define('lx-lines', LxLines)
