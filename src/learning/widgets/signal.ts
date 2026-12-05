/** <lx-signal>: an EEG-like trace with filter, bands and sampling (Learning v2 P6-07). */
import { num, strings } from '../reader-strings'
import { player } from './motion'
import {
  analyse,
  initialState,
  renderSpectrumSvg,
  renderStackSvg,
  renderTimeSvg,
  timeX,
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
    const stack = this.querySelector<HTMLElement>('.lx-sg__stack')
    /** Components shown in the stack (all, unless the build-up is playing). */
    let upto = cfg.comps.length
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
        if (stack) stack.innerHTML = renderStackSvg(cfg, st, upto)
        status.textContent = signalStatus(t, cfg, st, a, num)
      })
    }
    this.playback(cfg, (k) => {
      if (k === upto) return
      upto = k
      if (stack) stack.innerHTML = renderStackSvg(cfg, st, upto)
    })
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

  /** One play button: the stack builds up and the cursor sweeps the trace. */
  private playback(cfg: SignalConfig, setUpto: (k: number) => void): void {
    if (!cfg.sweep && !cfg.stack) return
    const slot = document.createElement('div')
    slot.className = 'lx-anim'
    this.querySelector('.lx-sg__views')?.after(slot)
    const n = cfg.comps.length
    const STEP = 1.1
    const build = cfg.stack ? n * STEP + 1.4 : 0
    const lap = cfg.duration + 0.5
    const end = Math.max(build, cfg.sweep ? lap * 4 : 0)
    const sweepAt = (u: number | null) => {
      const svg = this.querySelector('.lx-sg__time svg')
      const rect = svg?.querySelector('.lx-sg__clip')
      const cur = svg?.querySelector<SVGPathElement>('.lx-sg__cursor')
      if (!rect || !cur) return
      svg!.classList.toggle('is-sweeping', u !== null)
      const x = timeX(cfg, (u ?? 1) * cfg.duration)
      rect.setAttribute('width', String(u === null ? 10000 : x))
      cur.setAttribute(
        'transform',
        `translate(${(x - timeX(cfg, 0)).toFixed(1)} 0)`,
      )
    }
    player(this, slot, {
      frame: (s) => {
        if (cfg.stack) setUpto(Math.min(n, 1 + Math.floor(s / STEP)))
        if (cfg.sweep) sweepAt(Math.min(1, (s % lap) / cfg.duration))
        return s < end
      },
      done: () => {
        setUpto(n)
        sweepAt(null)
      },
    })
  }
}

if (!customElements.get('lx-signal'))
  customElements.define('lx-signal', LxSignal)
