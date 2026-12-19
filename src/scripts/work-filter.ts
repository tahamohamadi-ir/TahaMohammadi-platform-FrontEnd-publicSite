/** Client-side area filter for FeaturedWork grids and lists.
 * Works progressively: all records remain visible when JS is disabled. */
export function initWorkFilter(root: HTMLElement): void {
  const filters = root.querySelector<HTMLElement>('[data-filters]')
  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-areas]'))
  const count = root.querySelector<HTMLElement>('[data-count]')
  if (!filters || items.length === 0) return

  const apply = (area: number): void => {
    let shown = 0
    for (const item of items) {
      const areas = (item.dataset.areas ?? '').split(' ').filter(Boolean)
      const on = area < 0 || areas.includes(String(area))
      item.hidden = !on
      if (on) shown += 1
    }
    filters.querySelectorAll<HTMLElement>('.pg-chip').forEach((chip) => {
      chip.setAttribute(
        'aria-pressed',
        String(Number(chip.dataset.area) === area),
      )
    })
    if (count) {
      count.textContent = (count.dataset.template ?? '')
        .replace('{n}', String(shown))
        .replace('{total}', String(items.length))
    }
  }

  filters.addEventListener('click', (event) => {
    const chip = (event.target as Element).closest<HTMLElement>('.pg-chip')
    if (chip) apply(Number(chip.dataset.area))
  })
  apply(-1)
}
