/** <lx-matmul>: highlight the row and column behind each product entry (P6-01). */
import { emit, lessonKey } from '../events'
import { fmt, num, strings } from '../reader-strings'
import { explain, product, type MatmulConfig } from './matmul-model'
import { Frac } from './rowops-model'

class LxMatmul extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: MatmulConfig
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const c = product(cfg)
    const select = (i: number, j: number) => {
      this.querySelectorAll('.is-hot').forEach((el) =>
        el.classList.remove('is-hot'),
      )
      this.querySelectorAll(`.lx-mm__a tr:nth-child(${i + 1}) td`).forEach(
        (el) => el.classList.add('is-hot'),
      )
      this.querySelectorAll(`.lx-mm__b td[data-c="${j}"]`).forEach((el) =>
        el.classList.add('is-hot'),
      )
      this.querySelector(
        `.lx-mm__c td[data-r="${i}"][data-c="${j}"]`,
      )?.classList.add('is-hot')
    }

    if (!cfg.fill) {
      this.addEventListener('click', (e) => {
        const b = (e.target as Element).closest<HTMLElement>('.lx-mm__cell')
        if (!b) return
        const i = Number(b.dataset.r)
        const j = Number(b.dataset.c)
        select(i, j)
        status.textContent = explain(cfg, i, j)
        status.dir = 'ltr'
      })
      return
    }

    // Fill mode: every product entry becomes an answer box.
    const left = new Set<string>()
    let moves = 0
    this.querySelectorAll<HTMLElement>('.lx-mm__cell').forEach((b) => {
      const i = Number(b.dataset.r)
      const j = Number(b.dataset.c)
      const input = document.createElement('input')
      input.className = 'lx-mm__in'
      input.inputMode = 'decimal'
      input.dir = 'ltr'
      input.setAttribute('aria-label', `c${i + 1}${j + 1}`)
      left.add(`${i},${j}`)
      input.addEventListener('focus', () => select(i, j))
      input.addEventListener('change', () => {
        let ok: boolean
        try {
          const v = Frac.of(
            input.value.replace(/[۰-۹]/g, (d) =>
              String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)),
            ),
          )
          ok = v.n === c[i][j].n && v.d === c[i][j].d
        } catch {
          ok = false
        }
        moves++
        input.classList.toggle('is-ok', ok)
        input.classList.toggle('is-bad', !ok && input.value !== '')
        if (ok) left.delete(`${i},${j}`)
        else left.add(`${i},${j}`)
        if (!ok) status.textContent = t.mmWrong
        else if (left.size)
          status.textContent = fmt(t.mmLeft, { n: num(left.size) })
        else {
          status.textContent = t.mmDone
          status.classList.add('is-ok')
          emit('widget-goal', { lesson: lessonKey(this), id: cfg.id, moves })
        }
        status.dir = 'auto'
      })
      b.replaceWith(input)
    })
  }
}

if (!customElements.get('lx-matmul'))
  customElements.define('lx-matmul', LxMatmul)
