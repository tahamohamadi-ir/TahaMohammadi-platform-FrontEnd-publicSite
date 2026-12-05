/** <lx-plot>: functions of x driven by page variables (Learning v2 P6-04). */
import { evalExpr, exprVars, parseExpr, roundTo } from '../expr'
import { num } from '../reader-strings'
import { bindParams, getVars, initVar, onVars, setVar } from '../vars'
import { H, W, renderPlotSvg, scale, type PlotConfig } from './plot-model'

class LxPlot extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let data: { cfg: PlotConfig; vars: Record<string, number> }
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
    bindParams(this, num)
    const plane = this.querySelector<HTMLElement>('.lx-plot__plane')!
    const names = new Set<string>(Object.keys(cfg.params))
    const read = (src: string) => {
      try {
        exprVars(parseExpr(src), names)
      } catch {
        /* validated at build time */
      }
    }
    cfg.fns.forEach((f) => read(f.f))
    cfg.points.forEach((p) => {
      read(p.x)
      read(p.y)
    })
    if (cfg.shade) {
      read(cfg.shade.from)
      read(cfg.shade.to)
    }
    names.delete('x')

    let queued = false
    const draw = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        plane.innerHTML = renderPlotSvg(cfg, getVars())
      })
    }
    onVars(names, draw)
    draw()

    if (!cfg.trace) return
    const trace = cfg.trace
    const [min, max, step] = cfg.params[trace.var]
    const s = scale(cfg)
    const f = parseExpr(cfg.fns[trace.fn].f)
    const setX = (x: number) =>
      setVar(
        trace.var,
        Math.max(
          min,
          Math.min(max, roundTo(Math.round((x - min) / step) * step + min, 6)),
        ),
        this,
      )
    let dragging = false
    const toX = (e: PointerEvent) => {
      const svg = plane.querySelector('svg')!
      const r = svg.getBoundingClientRect()
      return s.ix(((e.clientX - r.left) / r.width) * W)
    }
    plane.addEventListener('pointerdown', (e) => {
      const svg = plane.querySelector('svg')
      if (!svg) return
      const r = svg.getBoundingClientRect()
      const x = getVars()[trace.var]
      const y = evalExpr(f, { ...getVars(), x })
      const px = r.left + (s.sx(x) / W) * r.width
      const py = r.top + (s.sy(y) / H) * r.height
      if (Math.hypot(e.clientX - px, e.clientY - py) > 28) return
      dragging = true
      plane.setPointerCapture(e.pointerId)
      e.preventDefault()
    })
    plane.addEventListener('pointermove', (e) => dragging && setX(toX(e)))
    const end = () => (dragging = false)
    plane.addEventListener('pointerup', end)
    plane.addEventListener('pointercancel', end)
    plane.classList.add('has-trace')
  }
}

if (!customElements.get('lx-plot')) customElements.define('lx-plot', LxPlot)
