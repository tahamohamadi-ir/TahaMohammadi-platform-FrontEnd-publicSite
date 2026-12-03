/** <lx-planes3d>: turn the view; coefficients follow page variables (P6-03). */
import { exprVars, parseExpr } from '../expr'
import { fmt, num, strings } from '../reader-strings'
import { getVars, initVar, onVars } from '../vars'
import {
  classify,
  planesAt,
  renderPlanes3dSvg,
  statusOf,
  type Planes3dConfig,
  type View,
} from './planes3d-model'

class LxPlanes3d extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let data: { cfg: Planes3dConfig; vars: Record<string, number> }
    try {
      data = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const { cfg } = data
    for (const [k, v] of Object.entries(data.vars)) initVar(k, v)
    const t = strings()
    const plane = this.querySelector<HTMLElement>('.lx-p3__plane')!
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const ctl = this.querySelector<HTMLElement>('.lx-p3__ctl')!
    const view: View = { yaw: cfg.yaw, pitch: cfg.pitch }
    const inputs = [...ctl.querySelectorAll<HTMLInputElement>('input[data-k]')]
    ctl.hidden = false

    let queued = false
    let lastStatus = ''
    const draw = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        const vars = getVars()
        plane.innerHTML = renderPlanes3dSvg(cfg, vars, view)
        const st = statusOf(classify(planesAt(cfg, vars)))
        const text = fmt(t[st.key], {
          p: st.p.replace(/-?\d+(\.\d+)?/g, (d) => num(Number(d))),
        })
        if (text !== lastStatus) status.textContent = lastStatus = text
        for (const input of inputs) {
          const k = input.dataset.k as keyof View
          input.value = String(Math.round(view[k]))
          const out = input.parentElement?.querySelector('output')
          if (out) out.textContent = `${num(Math.round(view[k]))}°`
        }
      })
    }
    for (const input of inputs)
      input.addEventListener('input', () => {
        view[input.dataset.k as keyof View] = Number(input.value)
        draw()
      })

    let start: { x: number; y: number; yaw: number; pitch: number } | null =
      null
    plane.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, ...view }
      plane.setPointerCapture(e.pointerId)
      e.preventDefault()
    })
    plane.addEventListener('pointermove', (e) => {
      if (!start) return
      let yaw = start.yaw + (e.clientX - start.x) * 0.6
      yaw = ((((yaw + 180) % 360) + 360) % 360) - 180
      view.yaw = yaw
      view.pitch = Math.max(
        0,
        Math.min(80, start.pitch + (e.clientY - start.y) * 0.4),
      )
      draw()
    })
    const end = () => (start = null)
    plane.addEventListener('pointerup', end)
    plane.addEventListener('pointercancel', end)

    const names = new Set<string>()
    cfg.planes.flat().forEach((s) => exprVars(parseExpr(s), names))
    if (names.size) onVars(names, draw)
    draw()
  }
}

if (!customElements.get('lx-planes3d'))
  customElements.define('lx-planes3d', LxPlanes3d)
