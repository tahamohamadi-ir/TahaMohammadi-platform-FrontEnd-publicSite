/** <lx-cards>: review cards; "add to review" puts a card in the Leitner deck. */
import { load, save } from '../progress'
import { strings } from '../reader-strings'

class LxCards extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    const t = strings()
    const store = load()
    this.querySelectorAll<HTMLElement>('.lx-card').forEach((card) => {
      const id = card.dataset.card ?? ''
      const button = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'lx-btn',
      })
      const paint = () => {
        const on = Boolean(store.cards[id])
        button.setAttribute('aria-pressed', String(on))
        button.textContent = on ? t.inReview : t.addReview
      }
      button.onclick = () => {
        if (store.cards[id]) delete store.cards[id]
        else store.cards[id] = { box: 1, due: Date.now() }
        save()
        paint()
      }
      paint()
      card.append(button)
    })
  }
}

if (!customElements.get('lx-cards')) customElements.define('lx-cards', LxCards)
