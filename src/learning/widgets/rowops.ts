/** <lx-rowops>: row operations with exact fractions (Learning v2 P3-04). */
import { emit, lessonKey } from '../events'
import { fmt, strings } from '../reader-strings'
import {
  Frac,
  apply,
  changedRows,
  detFactor,
  isRef,
  isRref,
  matrixHtml,
  opLabel,
  parseOp,
  toMatrix,
  type Matrix,
  type RowOp,
} from './rowops-model'

interface Config {
  id: string
  matrix: string[][]
  goal: 'ref' | 'rref' | 'det' | 'none'
  script: string[]
  trackDet: boolean
  augment: boolean
  maxMoves: number
}

class LxRowops extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: Config
    let start: Matrix
    let script: RowOp[]
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '{}',
      ) as Config
      start = toMatrix(cfg.matrix)
      script = cfg.script.map((l) => parseOp(l, start.length))
    } catch {
      return
    }
    const t = strings()
    const n = start.length
    const id = this.id
    const rowOpts = (sel: number) =>
      Array.from(
        { length: n },
        (_, i) =>
          `<option value="${i + 1}"${i === sel ? ' selected' : ''}>R${i + 1}</option>`,
      ).join('')

    const live = document.createElement('div')
    live.className = 'lx-rowops__live'
    live.innerHTML =
      `<div class="lx-rowops__mat"></div>` +
      `<div class="lx-rowops__ctl" dir="ltr">` +
      `<label><span>${t.rowsLabel}</span><select data-op>` +
      `<option value="swap">${t.rowSwap}</option><option value="scale">${t.rowScale}</option><option value="add">${t.rowAdd}</option></select></label>` +
      `<label><span>i</span><select data-i>${rowOpts(0)}</select></label>` +
      `<label data-jwrap><span>j</span><select data-j>${rowOpts(Math.min(1, n - 1))}</select></label>` +
      `<label data-kwrap hidden><span>${t.factorLabel}</span><input data-k value="1" size="5" inputmode="decimal" autocomplete="off"></label>` +
      `<button type="button" class="lx-btn lx-btn--primary" data-apply>${t.rowApply}</button>` +
      `<button type="button" class="lx-btn" data-undo>${t.rowUndo}</button>` +
      `<button type="button" class="lx-btn" data-reset>${t.rowReset}</button>` +
      (script.length
        ? `<button type="button" class="lx-btn" data-play>${t.rowNext}</button>`
        : '') +
      `</div><ol class="lx-rowops__log" dir="ltr"></ol>` +
      `<p class="lx-status" aria-live="polite"></p>`
    this.querySelector('.lx-rowops__static')?.setAttribute('hidden', '')
    this.append(live)

    const $ = <T extends Element>(s: string) => live.querySelector<T>(s)!
    const opSel = $<HTMLSelectElement>('[data-op]')
    const iSel = $<HTMLSelectElement>('[data-i]')
    const jSel = $<HTMLSelectElement>('[data-j]')
    const kIn = $<HTMLInputElement>('[data-k]')
    const status = $<HTMLElement>('.lx-status')
    const log = $<HTMLOListElement>('.lx-rowops__log')
    const matBox = $<HTMLElement>('.lx-rowops__mat')
    let history: { m: Matrix; op: RowOp; factor: Frac }[] = []
    let played = 0
    let announced = false

    const current = () => history.at(-1)?.m ?? start
    const factor = () => history.reduce((f, h) => f.mul(h.factor), new Frac(1))

    const render = () => {
      const last = history.at(-1)
      matBox.innerHTML = matrixHtml(
        current(),
        last ? changedRows(last.op) : [],
        cfg.augment,
      )
      log.innerHTML = history.map((h) => `<li>${opLabel(h.op)}</li>`).join('')
      const msgs: string[] = []
      if (cfg.trackDet) msgs.push(fmt(t.rowFactor, { k: String(factor()) }))
      if (history.length) msgs.push(fmt(t.rowMoves, { n: history.length }))
      const m = current()
      const reached =
        (cfg.goal === 'rref' && isRref(m)) ||
        (cfg.goal === 'ref' && isRef(m)) ||
        (cfg.goal === 'det' && isRef(m))
      if (reached && history.length) {
        msgs.unshift(cfg.goal === 'rref' ? t.rowRref : t.rowRef)
        if (!announced) {
          announced = true
          emit(
            'widget-goal',
            {
              lesson: lessonKey(this),
              id: id.replace(/^lx-/, ''),
              moves: history.length,
            },
            this,
          )
        }
      }
      status.className = `lx-status${reached && history.length ? ' is-ok' : ''}`
      status.textContent = msgs.join(' · ')
      const kind = opSel.value
      $<HTMLElement>('[data-jwrap]').hidden = kind === 'scale'
      $<HTMLElement>('[data-kwrap]').hidden = kind === 'swap'
    }

    const push = (op: RowOp) => {
      history = [
        ...history,
        { m: apply(current(), op), op, factor: detFactor(op) },
      ]
      render()
    }

    opSel.onchange = render
    $<HTMLButtonElement>('[data-apply]').onclick = () => {
      const kind = opSel.value
      const text =
        kind === 'swap'
          ? `swap ${iSel.value} ${jSel.value}`
          : kind === 'scale'
            ? `scale ${iSel.value} ${kIn.value}`
            : `add ${iSel.value} ${jSel.value} ${kIn.value}`
      try {
        push(parseOp(text, n))
      } catch {
        status.className = 'lx-status is-off'
        status.textContent = t.rowBadK
      }
    }
    $<HTMLButtonElement>('[data-undo]').onclick = () => {
      history = history.slice(0, -1)
      played = Math.min(played, history.length)
      render()
    }
    $<HTMLButtonElement>('[data-reset]').onclick = () => {
      history = []
      played = 0
      announced = false
      render()
    }
    live
      .querySelector<HTMLButtonElement>('[data-play]')
      ?.addEventListener('click', (e) => {
        if (played >= script.length) {
          history = []
          played = 0
        }
        push(script[played++])
        ;(e.currentTarget as HTMLButtonElement).disabled = false
      })
    render()
  }
}

if (!customElements.get('lx-rowops'))
  customElements.define('lx-rowops', LxRowops)
