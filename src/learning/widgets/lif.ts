/** <lx-lif>: a leaky integrate-and-fire neuron driven by a slider (Learning v2 P6-07). */
import { fmt, num, strings } from '../reader-strings'
import {
  initialLif,
  renderFiSvg,
  renderLifSvg,
  rheobase,
  simulate,
  type LifConfig,
} from './lif-model'

class LxLif extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: LifConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const st = initialLif(cfg)
    const plane = this.querySelector<HTMLElement>('.lx-lif__plane')!
    const fi = this.querySelector<HTMLElement>('.lx-lif__fiwrap')
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const ctl = this.querySelector<HTMLElement>(':scope > .lx-params')
    const labels = {
      time: t.lifTime ?? '',
      volt: t.lifVolt ?? '',
      current: t.lifCurrent ?? '',
      rate: t.lifRate ?? '',
    }
    let queued = false
    const draw = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        const run = simulate(cfg, st)
        plane.innerHTML = renderLifSvg(cfg, st, run, labels)
        if (fi) fi.innerHTML = renderFiSvg(cfg, st, labels)
        status.textContent = run.spikes.length
          ? fmt(t.lifSpikes, { n: num(run.spikes.length), r: num(run.rate) })
          : fmt(t.lifSilent, {
              v: num(Math.min(run.vinf, st.vth)),
              i: num(Math.round(rheobase(cfg, st) * 100) / 100),
            })
      })
    }
    if (!ctl) return
    ctl.hidden = false
    ctl.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement
      const k = el.dataset.k
      if (!k) return
      const v = Number(el.value)
      const out = el.parentElement?.querySelector('output')
      if (out) out.textContent = num(v)
      if (k === 'current') st.current = v
      else if (k === 'tau') st.tau = v
      else if (k === 'vth') st.vth = v
      else if (k === 'noise') st.noise = v
      draw()
    })
  }
}

if (!customElements.get('lx-lif')) customElements.define('lx-lif', LxLif)
