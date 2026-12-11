/**
 * Roadmap pages, client side (ROADMAP-V1 §6–7). Everything here is an
 * enhancement: without JavaScript the map links to the list and the list holds
 * every step. With it, steps are coloured from this browser's learning progress,
 * "I know this" can be toggled, and a "next step" is suggested.
 */
import { on } from './events'
import { load } from './progress'
import {
  coreProgress,
  isKnown,
  nextStep,
  nodeState,
  setKnown,
  type ReaderState,
} from './roadmap-progress'
import { startSync } from './sync'

interface Item {
  id: string
  el: HTMLElement
  importance: string
  choice: string | null
  requires: string[]
  keys: string[]
}

function parseKeys(raw: string | undefined): string[] {
  try {
    const v = JSON.parse(raw || '[]')
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : []
  } catch {
    return []
  }
}

function percent(locale: string, share: number): string {
  const n = Math.round(share * 100)
  return locale === 'fa'
    ? `${new Intl.NumberFormat('fa-IR').format(n)}٪`
    : `${n}%`
}

export function initRoadmapPage(): void {
  const root = document.querySelector<HTMLElement>('[data-roadmap]')
  if (!root) return
  const slug = root.dataset.roadmap ?? ''
  const locale = root.dataset.locale ?? 'en'
  const items: Item[] = [
    ...root.querySelectorAll<HTMLElement>('.rm-item[data-node]'),
  ].map((el) => ({
    id: el.dataset.node ?? '',
    el,
    importance: el.dataset.importance ?? 'core',
    choice: el.dataset.choice ?? null,
    requires: (el.dataset.requires ?? '').split(' ').filter(Boolean),
    keys: parseKeys(el.dataset.keys),
  }))
  const svgNodes = new Map<string, Element>()
  root
    .querySelectorAll('svg [data-node]')
    .forEach((el) => svgNodes.set(el.getAttribute('data-node') ?? '', el))
  const stateLabels: Record<string, string> = JSON.parse(
    root.dataset.states ?? '{}',
  )

  const render = () => {
    const store = load()
    const states = new Map<string, ReaderState>()
    for (const item of items)
      states.set(item.id, nodeState(store, slug, item.id, item.keys))
    const state = (id: string) => states.get(id) ?? 'todo'
    const next = nextStep(items, state)
    for (const item of items) {
      const s = state(item.id)
      item.el.dataset.state = s
      item.el.classList.toggle('rm-item--next', item.id === next)
      const label = item.el.querySelector<HTMLElement>('[data-state-label]')
      if (label) {
        label.hidden = s === 'todo'
        label.textContent = stateLabels[s] ?? s
      }
      const btn = item.el.querySelector<HTMLButtonElement>(
        '[data-known-toggle]',
      )
      if (btn) {
        const known = s === 'known'
        btn.setAttribute('aria-pressed', String(known))
        btn.textContent = (known ? btn.dataset.off : btn.dataset.on) ?? ''
        // A step finished through its lessons needs no "I know this".
        btn.hidden = s === 'done'
      }
      const node = svgNodes.get(item.id)
      if (node) {
        node.setAttribute('data-state', s)
        node.classList.toggle('rm-node--next', item.id === next)
      }
    }
    const progress = root.querySelector<HTMLElement>('[data-roadmap-progress]')
    if (progress)
      progress.textContent = percent(locale, coreProgress(items, state))
    const nextLink = root.querySelector<HTMLAnchorElement>('[data-next-node]')
    const doneNote = root.querySelector<HTMLElement>('[data-next-done]')
    const open = root.querySelector<HTMLAnchorElement>('[data-next-open]')
    const nextItem = items.find((i) => i.id === next)
    if (nextLink && doneNote && open) {
      nextLink.hidden = !nextItem
      doneNote.hidden = Boolean(nextItem)
      open.hidden = true
      if (nextItem) {
        nextLink.textContent =
          nextItem.el.querySelector('.rm-item__title')?.textContent ?? ''
        nextLink.href = `#n-${nextItem.id}`
        // Open the first unfinished lesson of the step, else its first page.
        const target =
          nextItem.keys.find((k) => !store.lessons[k]?.done) ?? null
        const links = [
          ...nextItem.el.querySelectorAll<HTMLAnchorElement>('.rm-links a'),
        ]
        const byKey = target
          ? links.find((a) =>
              a.pathname.endsWith(`/${target.replace('/', '/lessons/')}/`),
            )
          : undefined
        const href = byKey?.href ?? links[0]?.href
        if (href) {
          open.href = href
          open.hidden = false
        }
      }
    }
  }

  root.addEventListener('click', (event) => {
    const btn = (event.target as Element).closest<HTMLButtonElement>(
      '[data-known-toggle]',
    )
    if (!btn) return
    const id = btn.closest<HTMLElement>('.rm-item')?.dataset.node
    if (!id) return
    setKnown(slug, id, !isKnown(slug, id))
    render()
  })

  // Clicking a step on the map brings its entry into view and focuses it.
  root.querySelector('svg')?.addEventListener('click', (event) => {
    const link = (event.target as Element).closest('a[data-node]')
    if (!link) return
    const item = document.getElementById(`n-${link.getAttribute('data-node')}`)
    if (!item) return
    event.preventDefault()
    history.replaceState(null, '', `#n-${item.dataset.node}`)
    item.setAttribute('tabindex', '-1')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    item.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'center',
    })
    item.focus({ preventScroll: true })
    item.classList.remove('rm-item--flash')
    void item.offsetWidth
    item.classList.add('rm-item--flash')
  })

  const coreOnly = root.querySelector<HTMLInputElement>('[data-core-only]')
  coreOnly?.addEventListener('change', () => {
    root.classList.toggle('rm-page--core', coreOnly.checked)
  })

  render()
  on('game-changed', render)
  addEventListener('storage', (e) => {
    if (e.key === 'lx:v2') location.reload()
  })
  startSync()
}

export function initRoadmapCards(): void {
  const store = load()
  document
    .querySelectorAll<HTMLElement>('[data-roadmap-card]')
    .forEach((card) => {
      const slug = card.dataset.roadmapCard ?? ''
      let keys: Record<string, string[]> = {}
      try {
        keys = JSON.parse(card.dataset.keys ?? '{}')
      } catch {
        return
      }
      const order = Object.keys(keys).map((id) => ({
        id,
        importance: 'core',
        requires: [],
      }))
      const share = coreProgress(order, (id) =>
        nodeState(store, slug, id, keys[id] ?? []),
      )
      const out = card.querySelector<HTMLElement>('[data-roadmap-progress]')
      if (!out || share === 0) return
      const locale = document.documentElement.lang === 'fa' ? 'fa' : 'en'
      out.textContent =
        (locale === 'fa' ? 'پیشرفت تو: ' : 'Your progress: ') +
        percent(locale, share)
      out.hidden = false
    })
}
