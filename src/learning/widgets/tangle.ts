/**
 * <lx-num> and <lx-out> (Learning v2 P3-03): numbers inside a sentence that
 * the reader drags (or steps with the keyboard, or types after Enter), and
 * values computed from them.
 */
import { evalExpr, exprVars, parseExpr, roundTo, type Expr } from '../expr'
import { num } from '../reader-strings'
import { getVars, initVar, onVars, setVar } from '../vars'

const PX_PER_STEP = 8

const decimals = (step: number) => {
  const s = String(step)
  return s.includes('.') ? s.split('.')[1].length : 0
}

class LxNum extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    const name = this.dataset.var ?? ''
    const min = Number(this.dataset.min)
    const max = Number(this.dataset.max)
    const step = Number(this.dataset.step) || 1
    const dp = decimals(step)
    if (!name || !Number.isFinite(min) || !Number.isFinite(max)) return
    initVar(name, Number(this.dataset.value))
    const clamp = (v: number) =>
      Math.max(
        min,
        Math.min(max, roundTo(Math.round((v - min) / step) * step + min, dp)),
      )

    this.tabIndex = 0
    this.setAttribute('role', 'slider')
    this.setAttribute('aria-valuemin', String(min))
    this.setAttribute('aria-valuemax', String(max))
    this.setAttribute('aria-label', name)
    const show = () => {
      const v = getVars()[name]
      if (!this.querySelector('input')) this.textContent = num(v)
      this.setAttribute('aria-valuenow', String(v))
      this.setAttribute('aria-valuetext', num(v))
    }
    show()
    onVars([name], show)

    const set = (v: number) => setVar(name, clamp(v), this)
    this.addEventListener('keydown', (e) => {
      const v = getVars()[name]
      const big = Math.max(step, (max - min) / 10)
      const moves: Record<string, number> = {
        ArrowRight: step,
        ArrowUp: step,
        ArrowLeft: -step,
        ArrowDown: -step,
        PageUp: big,
        PageDown: -big,
      }
      if (e.key in moves) set(v + moves[e.key])
      else if (e.key === 'Home') set(min)
      else if (e.key === 'End') set(max)
      else if (e.key === 'Enter') this.edit()
      else return
      e.preventDefault()
    })

    let start: { x: number; v: number } | null = null
    this.addEventListener('pointerdown', (e) => {
      if (this.querySelector('input')) return
      start = { x: e.clientX, v: getVars()[name] }
      this.setPointerCapture(e.pointerId)
      this.classList.add('is-drag')
      e.preventDefault()
    })
    this.addEventListener('pointermove', (e) => {
      if (!start) return
      // Rightward always increases, also on RTL pages: a number line runs left to right.
      set(start.v + Math.round((e.clientX - start.x) / PX_PER_STEP) * step)
    })
    const end = () => {
      start = null
      this.classList.remove('is-drag')
    }
    this.addEventListener('pointerup', end)
    this.addEventListener('pointercancel', end)
    this.addEventListener('dblclick', () => this.edit())
  }

  private edit(): void {
    if (this.querySelector('input')) return
    const name = this.dataset.var ?? ''
    const input = document.createElement('input')
    input.type = 'number'
    input.dir = 'ltr'
    input.min = this.dataset.min ?? ''
    input.max = this.dataset.max ?? ''
    input.step = this.dataset.step ?? '1'
    input.value = String(getVars()[name])
    input.className = 'lx-num__input'
    this.textContent = ''
    this.append(input)
    input.focus()
    input.select()
    const done = (commit: boolean) => {
      const v = Number(input.value)
      input.remove()
      this.textContent = num(getVars()[name])
      if (commit && input.value !== '' && Number.isFinite(v)) {
        const min = Number(this.dataset.min)
        const max = Number(this.dataset.max)
        setVar(name, Math.max(min, Math.min(max, v)), this)
      }
      this.focus()
    }
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Enter') done(true)
      else if (e.key === 'Escape') done(false)
    })
    input.addEventListener('blur', () => input.isConnected && done(true))
  }
}

class LxOut extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let e: Expr
    try {
      e = parseExpr(this.dataset.e ?? '')
    } catch {
      return
    }
    const digits = Number(this.dataset.digits ?? 2)
    this.setAttribute('aria-live', 'polite')
    const show = () => {
      const v = evalExpr(e, getVars())
      if (Number.isFinite(v)) this.textContent = num(roundTo(v, digits))
      else if (Object.keys(getVars()).length) this.textContent = '…'
    }
    onVars(exprVars(e), show)
    // Numbers earlier in the page register their defaults first.
    queueMicrotask(show)
  }
}

if (!customElements.get('lx-num')) customElements.define('lx-num', LxNum)
if (!customElements.get('lx-out')) customElements.define('lx-out', LxOut)
