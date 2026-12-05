/**
 * <lx-conceptmap>: arrows between the server-rendered concept chips, and a
 * tap on a concept lights up what it needs and what it leads to (P6-05).
 */
const NS = 'http://www.w3.org/2000/svg'

class LxConceptmap extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let edges: string[][]
    try {
      edges = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      ).edges
    } catch {
      return
    }
    const layers = this.querySelector<HTMLElement>('.lx-cm__layers')!
    const nodes = new Map(
      [...layers.querySelectorAll<HTMLElement>('.lx-cm__node')].map((n) => [
        n.dataset.id!,
        n,
      ]),
    )
    const svg = document.createElementNS(NS, 'svg')
    svg.classList.add('lx-cm__lines')
    svg.setAttribute('aria-hidden', 'true')
    layers.prepend(svg)
    this.classList.add('is-live')
    this.querySelector<HTMLElement>('.lx-cm__hint')!.hidden = false

    const paths = edges
      .filter(([a, b]) => nodes.has(a) && nodes.has(b))
      .map(([a, b]) => {
        const p = document.createElementNS(NS, 'path')
        p.dataset.a = a
        p.dataset.b = b
        svg.append(p)
        return p
      })
    const draw = () => {
      const box = layers.getBoundingClientRect()
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`)
      for (const p of paths) {
        const a = nodes.get(p.dataset.a!)!.getBoundingClientRect()
        const b = nodes.get(p.dataset.b!)!.getBoundingClientRect()
        const x1 = a.left + a.width / 2 - box.left
        const x2 = b.left + b.width / 2 - box.left
        const down = b.top >= a.bottom - 1
        const y1 = (down ? a.bottom : a.top + a.height / 2) - box.top
        const y2 = (down ? b.top - 4 : b.top + b.height / 2) - box.top
        const k = Math.max(16, Math.abs(y2 - y1) / 2)
        p.setAttribute(
          'd',
          `M${x1} ${y1}C${x1} ${y1 + k} ${x2} ${y2 - k} ${x2} ${y2}`,
        )
      }
    }
    draw()
    new ResizeObserver(draw).observe(layers)

    const reach = (start: string, dir: 0 | 1) => {
      const seen = new Set([start])
      const queue = [start]
      while (queue.length) {
        const cur = queue.shift()!
        for (const e of edges)
          if (e[dir] === cur && !seen.has(e[1 - dir])) {
            seen.add(e[1 - dir])
            queue.push(e[1 - dir])
          }
      }
      return seen
    }
    let active = ''
    const select = (id: string) => {
      active = active === id ? '' : id
      const up = active ? reach(active, 1) : new Set<string>()
      const down = active ? reach(active, 0) : new Set<string>()
      this.classList.toggle('has-focus', !!active)
      for (const [nid, n] of nodes) {
        n.classList.toggle('is-active', nid === active)
        n.classList.toggle('is-up', nid !== active && up.has(nid))
        n.classList.toggle('is-down', nid !== active && down.has(nid))
        n.setAttribute('aria-pressed', String(nid === active))
      }
      for (const p of paths) {
        const a = p.dataset.a!
        const b = p.dataset.b!
        p.classList.toggle('is-up', up.has(a) && up.has(b))
        p.classList.toggle('is-down', down.has(a) && down.has(b))
      }
    }
    for (const [id, n] of nodes) {
      n.tabIndex = 0
      n.setAttribute('role', 'button')
      n.setAttribute('aria-pressed', 'false')
      n.addEventListener('click', () => select(id))
      n.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          select(id)
        }
      })
    }
  }
}

if (!customElements.get('lx-conceptmap'))
  customElements.define('lx-conceptmap', LxConceptmap)
export {}
