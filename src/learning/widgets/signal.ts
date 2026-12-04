/** <lx-signal>: an EEG-like trace with filter, bands and sampling (Learning v2 P6-07). */
import { num, strings } from '../reader-strings'
import {
  analyse,
  initialState,
  renderSpectrumSvg,
  renderTimeSvg,
  signalStatus,
  type Artifact,
  type FilterKind,
  type SignalConfig,
} from './signal-model'

class LxSignal extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: SignalConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const st = initialState(cfg)
    const time = this.querySelector<HTMLElement>('.lx-sg__time')
    const spec = this.querySelector<HTMLElement>('.lx-sg__spec')
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const ctl = this.querySelector<HTMLElement>('.lx-sg__ctl')
    let queued = false
    const draw = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        const a = analyse(cfg, st)
        if (time)
          time.innerHTML = renderTimeSvg(cfg, st, a, { time: t.sgTime ?? '' })
        if (spec)
          spec.innerHTML = renderSpectrumSvg(cfg, st, a, {
            freq: t.sgFreq ?? '',
          })
        status.textContent = signalStatus(t, cfg, st, a, num)
      })
    }
    if (!ctl) return
    ctl.hidden = false
    ctl.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement
      const k = el.dataset.k
      if (el instanceof HTMLInputElement && el.dataset.art) {
        const art = el.dataset.art as Artifact
        st.artifacts = el.checked
          ? [...new Set([...st.artifacts, art])]
          : st.artifacts.filter((x) => x !== art)
      } else if (k === 'filter') st.filter = el.value as FilterKind
      else if (k) {
        const v = Number(el.value)
        const out = el.parentElement?.querySelector('output')
        if (out) out.textContent = num(v)
        if (k === 'noise') st.noise = v
        else if (k === 'fs') st.sampling = v
        else if (k[0] === 'a') st.amps[Number(k.slice(1))] = v
        else if (k[0] === 'f') st.freqs[Number(k.slice(1))] = v
      }
      draw()
    })
  }
}

if (!customElements.get('lx-signal'))
  customElements.define('lx-signal', LxSignal)
