/** <lx-lif>: a leaky integrate-and-fire neuron driven by a slider (Learning v2 P6-07). */
import { fmt, num, strings } from '../reader-strings'
import { player } from './motion'
import {
  initialLif,
  lifX,
  renderFiSvg,
  renderLifSvg,
  rheobase,
  simulate,
  type LifConfig,
  type LifRun,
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
    let run = simulate(cfg, st)
    let queued = false
    const draw = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        run = simulate(cfg, st)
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
    this.playback(cfg, () => run)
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

  /** Replay the run slowly: the trace draws, the cell fires on each spike. */
  private playback(cfg: LifConfig, current: () => LifRun): void {
    const plane = this.querySelector<HTMLElement>('.lx-lif__plane')
    const cell = this.querySelector<SVGSVGElement>('.lx-lif__cell')
    if (!plane || !cell) return
    const slot = document.createElement('div')
    slot.className = 'lx-anim'
    plane.before(slot)
    const ap = cell.querySelector<SVGCircleElement>('.lx-lif__ap')!
    const secs = Math.min(8, Math.max(3.5, cfg.duration / 40))
    let fired = 0
    let apAt = -1
    let flashAt = -1
    const at = (s: number | null) => {
      const svg = plane.querySelector('svg')
      const rect = svg?.querySelector('.lx-lif__clip')
      const cur = svg?.querySelector<SVGPathElement>('.lx-lif__cursor')
      svg?.classList.toggle('is-playing', s !== null)
      if (!rect || !cur) return
      const tms = s === null ? cfg.duration : (s / secs) * cfg.duration
      const x = lifX(cfg, Math.min(cfg.duration, tms))
      rect.setAttribute('width', s === null ? '10000' : x.toFixed(1))
      cur.setAttribute(
        'transform',
        `translate(${(x - lifX(cfg, 0)).toFixed(1)} 0)`,
      )
    }
    player(this, slot, {
      frame: (s) => {
        if (s < 0.05) fired = 0
        at(s)
        const tms = (s / secs) * cfg.duration
        const spikes = current().spikes
        while (fired < spikes.length && spikes[fired] <= tms) {
          fired++
          apAt = s
          flashAt = s
        }
        cell.classList.toggle('is-fire', flashAt >= 0 && s - flashAt < 0.12)
        const u = apAt < 0 ? 1 : (s - apAt) / 0.35
        ap.style.opacity = u < 1 ? '1' : '0'
        ap.setAttribute('cx', (57 + 129 * Math.min(1, u)).toFixed(1))
        return s < secs + 0.4
      },
      done: () => {
        at(null)
        cell.classList.remove('is-fire')
        ap.style.opacity = '0'
        fired = 0
        apAt = -1
      },
    })
  }
}

if (!customElements.get('lx-lif')) customElements.define('lx-lif', LxLif)
