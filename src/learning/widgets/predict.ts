/** <lx-predict>: hide the result until the reader has guessed (Learning v2 P3-02). */
import { on } from '../events'
import { strings } from '../reader-strings'

class LxPredict extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    const reveal = this.querySelector<HTMLElement>(':scope > [data-reveal]')
    if (!reveal) return
    reveal.hidden = true
    const note = document.createElement('p')
    note.className = 'lx-predict__hint'
    note.textContent = strings().predictHint ?? ''
    reveal.before(note)
    const open = () => {
      reveal.hidden = false
      note.remove()
      reveal.classList.add('is-open')
      off()
    }
    const off = on(
      'predict-answered',
      (_, e) => {
        if (this.contains(e.target as Node)) open()
      },
      this,
    )
  }
}

if (!customElements.get('lx-predict'))
  customElements.define('lx-predict', LxPredict)
