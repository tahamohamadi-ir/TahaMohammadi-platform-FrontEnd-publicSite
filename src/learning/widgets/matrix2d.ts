/** <lx-matrix2d>: drag î and ĵ, morph from I to A (Learning v2 P3-05). */
import { emit, lessonKey } from '../events'
import { strings } from '../reader-strings'
import {
  RANGE,
  S,
  SIZE,
  det2,
  lerpM,
  readoutHtml,
  reachesGoal,
  renderMatrix2dSvg,
  type M2,
  type Matrix2dConfig,
} from './matrix2d-model'

const snap = (v: number) =>
  Math.max(-RANGE, Math.min(RANGE, Math.round(v * 2) / 2))

class LxMatrix2d extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: Matrix2dConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '{}',
      ) as Matrix2dConfig
    } catch {
      return
    }
    const t = strings()
    const plane = this.querySelector<HTMLElement>('.lx-m2__plane')!
    const readout = this.querySelector<HTMLElement>('.lx-m2__readout')!
    const status = this.querySelector<HTMLElement>('.lx-status')!
    const alt = plane.querySelector('svg')?.getAttribute('aria-label') ?? ''
    let a: M2 = [
      [cfg.matrix[0][0], cfg.matrix[0][1]],
      [cfg.matrix[1][0], cfg.matrix[1][1]],
    ]
    let tt = 1
    let active: 'i' | 'j' = 'i'
    let done = false

    const foot = this.querySelector<HTMLElement>('.lx-m2__foot')!
    const ctl = document.createElement('div')
    ctl.className = 'lx-m2__ctl'
    ctl.innerHTML =
      '<div class="lx-slider" dir="ltr"><label></label><input type="range" min="0" max="1" step="0.05" value="1"><output>1</output></div>'
    const tIn = ctl.querySelector<HTMLInputElement>('input')!
    const tOut = ctl.querySelector('output')!
    const tLabel = ctl.querySelector('label')!
    tIn.id = this.id + '-t'
    tLabel.htmlFor = tIn.id
    tLabel.textContent = t.m2t
    if (cfg.presets.length) {
      const presets = document.createElement('div')
      presets.className = 'lx-m2__presets'
      cfg.presets.forEach(({ label }, index) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'lx-btn'
        button.dataset.preset = String(index)
        button.textContent = label
        presets.append(button)
      })
      ctl.append(presets)
    }
    foot.before(ctl)

    const render = () => {
      const m = lerpM(a, tt)
      plane.innerHTML = renderMatrix2dSvg(cfg, m, alt)
      const svg = plane.querySelector('svg')!
      if (cfg.editable && tt === 1) {
        for (const k of ['i', 'j'] as const) {
          const g = svg.querySelector<SVGGElement>(`.lx-m2__${k}`)
          if (!g) continue
          g.setAttribute('tabindex', '0')
          g.setAttribute('role', 'slider')
          g.setAttribute('aria-label', k === 'i' ? 'î' : 'ĵ')
          const col = k === 'i' ? 0 : 1
          g.setAttribute('aria-valuetext', `(${a[0][col]}, ${a[1][col]})`)
          g.classList.toggle('is-active', active === k)
          g.addEventListener('focus', () => (active = k))
        }
      }
      readout.innerHTML = readoutHtml(m, cfg.show.includes('det'))
      const msgs = [cfg.editable ? t.m2Drag : '']
      if (det2(m) < 0) msgs.unshift(t.m2Flip)
      let ok = false
      if (cfg.goal && reachesGoal(cfg, m)) {
        msgs.unshift(t.m2Goal)
        ok = true
        if (!done) {
          done = true
          emit(
            'widget-goal',
            {
              lesson: lessonKey(this),
              id: this.id.replace(/^lx-/, ''),
              moves: 1,
            },
            this,
          )
        }
      }
      status.className = `lx-status${ok ? ' is-ok' : ''}`
      status.textContent = msgs.filter(Boolean).join(' ')
      tOut.textContent = String(tt)
    }

    const setCol = (k: 'i' | 'j', x: number, y: number) => {
      const col = k === 'i' ? 0 : 1
      a = [
        [col === 0 ? snap(x) : a[0][0], col === 1 ? snap(x) : a[0][1]],
        [col === 0 ? snap(y) : a[1][0], col === 1 ? snap(y) : a[1][1]],
      ]
      tt = 1
      tIn.value = '1'
      render()
      plane.querySelector<SVGGElement>(`.lx-m2__${k}`)?.focus()
    }

    if (cfg.editable) {
      let dragging: 'i' | 'j' | null = null
      const toPlane = (e: PointerEvent) => {
        const r = plane.querySelector('svg')!.getBoundingClientRect()
        const sx = ((e.clientX - r.left) / r.width) * SIZE
        const sy = ((e.clientY - r.top) / r.height) * SIZE
        return [(sx - SIZE / 2) / S, (SIZE / 2 - sy) / S] as const
      }
      plane.addEventListener('pointerdown', (e) => {
        const g = (e.target as Element).closest('.lx-m2__i, .lx-m2__j')
        if (!g || tt !== 1) return
        dragging = g.classList.contains('lx-m2__i') ? 'i' : 'j'
        active = dragging
        plane.setPointerCapture(e.pointerId)
        e.preventDefault()
      })
      plane.addEventListener('pointermove', (e) => {
        if (!dragging) return
        const [x, y] = toPlane(e)
        setCol(dragging, x, y)
      })
      plane.addEventListener('pointerup', () => (dragging = null))
      plane.addEventListener('keydown', (e) => {
        const col = active === 'i' ? 0 : 1
        const d: Record<string, [number, number]> = {
          ArrowRight: [0.5, 0],
          ArrowLeft: [-0.5, 0],
          ArrowUp: [0, 0.5],
          ArrowDown: [0, -0.5],
        }
        const step = d[e.key]
        if (!step) return
        e.preventDefault()
        setCol(active, a[0][col] + step[0], a[1][col] + step[1])
      })
    }
    tIn.addEventListener('input', () => {
      tt = Number(tIn.value)
      render()
    })
    ctl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
      b.addEventListener('click', () => {
        const p = cfg.presets[Number(b.dataset.preset)]
        a = [
          [p.matrix[0][0], p.matrix[0][1]],
          [p.matrix[1][0], p.matrix[1][1]],
        ]
        tt = 1
        tIn.value = '1'
        render()
      }),
    )
    render()
  }
}

if (!customElements.get('lx-matrix2d'))
  customElements.define('lx-matrix2d', LxMatrix2d)
