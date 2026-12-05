/** <lx-vectors>: the linear-combination stage — sliders, drag, animated moves. */
import { fmt, strings } from '../reader-strings'
import {
  combine,
  det,
  formula,
  normalizeConfig,
  num,
  reaches,
  readoutHtml,
  renderVectorsSvg,
  solve,
  targetOnSpan,
  toPlane,
  C_MAX,
  C_MIN,
  type VectorsConfig,
} from './vectors-model'

class LxVectors extends HTMLElement {
  private cfg!: VectorsConfig
  private c: [number, number] = [1, 1]
  private frame = 0
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    try {
      this.cfg = normalizeConfig(
        JSON.parse(
          this.querySelector(':scope > script[type="application/json"]')
            ?.textContent ?? '{}',
        ),
      )
    } catch {
      return
    }
    this.c = [...(this.cfg.c ?? [1, 1])] as [number, number]
    this.classList.add('is-live')
    if (!det(this.cfg)) this.classList.add('is-parallel')
    const sliders = this.querySelector<HTMLElement>('.lx-vectors__sliders')
    if (sliders) sliders.hidden = false
    this.sliders().forEach((input, k) =>
      input.addEventListener('input', () => {
        cancelAnimationFrame(this.frame)
        this.c[k] = Number(input.value)
        this.paint()
      }),
    )
    const plane = this.querySelector<HTMLElement>('.lx-vectors__plane')!
    let dragging = false
    const drag = (e: PointerEvent) => {
      const svg = plane.querySelector('svg')
      if (!svg) return
      const r = svg.getBoundingClientRect()
      const vb = svg.viewBox.baseVal
      const [x, y] = toPlane(
        vb.x + ((e.clientX - r.left) / r.width) * vb.width,
        vb.y + ((e.clientY - r.top) / r.height) * vb.height,
      )
      const c = solve(this.cfg, x, y)
      if (c) {
        this.c = c
        this.paint()
      }
    }
    plane.addEventListener('pointerdown', (e) => {
      if (!det(this.cfg)) return
      dragging = true
      cancelAnimationFrame(this.frame)
      plane.setPointerCapture(e.pointerId)
      drag(e)
    })
    plane.addEventListener('pointermove', (e) => dragging && drag(e))
    plane.addEventListener('pointerup', () => (dragging = false))
    plane.addEventListener('pointercancel', () => (dragging = false))
    this.paint()
  }

  private sliders(): HTMLInputElement[] {
    return [...this.querySelectorAll<HTMLInputElement>('.lx-slider input')]
  }

  /** Animate to new coefficients; returns where they land, e.g. "(3, 4)". */
  setCoefficients(target: number[]): string {
    const goal: [number, number] = [
      Number(target[0]) || 0,
      Number(target[1]) || 0,
    ]
    const [x, y] = combine(this.cfg, goal)
    const clamp = (n: number) => Math.max(C_MIN, Math.min(C_MAX, n))
    const end: [number, number] = [clamp(goal[0]), clamp(goal[1])]
    cancelAnimationFrame(this.frame)
    if (this.reduced) {
      this.c = end
      this.paint()
    } else {
      const from = [...this.c]
      const t0 = performance.now()
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 560)
        const e = 1 - Math.pow(1 - k, 3)
        this.c =
          k === 1
            ? end
            : [
                from[0] + (end[0] - from[0]) * e,
                from[1] + (end[1] - from[1]) * e,
              ]
        this.paint()
        if (k < 1) this.frame = requestAnimationFrame(tick)
      }
      this.frame = requestAnimationFrame(tick)
    }
    return `(${num(x)}, ${num(y)})`
  }

  private paint(): void {
    const t = strings()
    const [x, y] = combine(this.cfg, this.c)
    this.querySelector('.lx-vectors__plane')!.innerHTML = renderVectorsSvg(
      this.cfg,
      this.c,
      `${formula(this.c)} = (${num(x)}, ${num(y)})`,
    )
    this.sliders().forEach((input, k) => {
      input.value = String(this.c[k])
      const out = input.parentElement?.querySelector('output')
      if (out) out.textContent = num(this.c[k])
    })
    this.querySelector('.lx-readout')!.innerHTML = readoutHtml(this.cfg, this.c)
    const status = this.querySelector<HTMLElement>('.lx-status')!
    status.className = 'lx-status'
    const target = this.cfg.target
    if (target) {
      const w = `w (${num(target[0])}, ${num(target[1])})`
      if (!targetOnSpan(this.cfg)) {
        status.textContent = fmt(t.offLine, { w })
        status.classList.add('is-off')
      } else if (reaches(this.cfg, this.c)) {
        status.textContent = fmt(t.reached, { f: `w = ${formula(this.c)}` })
        status.classList.add('is-ok')
      } else status.textContent = fmt(t.notYet, { w })
    } else status.textContent = det(this.cfg) ? t.dragHint : t.parallel
  }
}

if (!customElements.get('lx-vectors'))
  customElements.define('lx-vectors', LxVectors)
