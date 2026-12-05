/** <lx-depth>: one explanation at several depths, shown as tabs. */
class LxDepth extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    const panels = [
      ...this.querySelectorAll<HTMLElement>(':scope > .lx-depth__panel'),
    ]
    if (panels.length < 2) return
    const rtl = document.documentElement.dir === 'rtl'
    const bar = document.createElement('div')
    bar.className = 'lx-depth__tabs'
    bar.setAttribute('role', 'tablist')
    const tabs = panels.map((panel, i) => {
      const id = `${this.id || 'lx-depth'}-${Math.random().toString(36).slice(2, 7)}-${i}`
      panel.id = id
      panel.setAttribute('role', 'tabpanel')
      const tab = Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: panel.dataset.label ?? String(i + 1),
      })
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-controls', id)
      bar.append(tab)
      return tab
    })
    const pick = (k: number) => {
      tabs.forEach((tab, j) => {
        tab.setAttribute('aria-selected', String(j === k))
        tab.tabIndex = j === k ? 0 : -1
      })
      panels.forEach((p, j) => (p.hidden = j !== k))
    }
    tabs.forEach((tab, k) => {
      tab.onclick = () => pick(k)
      tab.onkeydown = (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1
        const n = (k + step + tabs.length) % tabs.length
        pick(n)
        tabs[n].focus()
      }
    })
    this.prepend(bar)
    this.classList.add('is-tabbed')
    pick(0)
  }
}

if (!customElements.get('lx-depth')) customElements.define('lx-depth', LxDepth)

export {}
