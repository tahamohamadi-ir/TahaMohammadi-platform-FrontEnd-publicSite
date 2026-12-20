/** Progressive scroll-linked timeline glow and milestone reveal.
 * Without JS or under reduced motion, the full glowing spine and every card
 * remain visible immediately. Scroll listeners only attach while intersecting. */
export function initJourneyTimeline(root: HTMLElement): void {
  const items = Array.from(root.querySelectorAll<HTMLElement>('.jp-item'))
  if (items.length === 0) return

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    root.style.setProperty('--jp-progress', '1')
    items.forEach((item) => item.classList.add('is-reached'))
    return
  }

  const itemObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-reached')
        }
      }
    },
    { rootMargin: '-12% 0px -12% 0px', threshold: 0.05 },
  )
  items.forEach((item) => itemObserver.observe(item))

  let rafId = 0
  let listening = false

  function updateProgress(): void {
    rafId = 0
    const rect = root.getBoundingClientRect()
    const anchor = window.innerHeight * 0.62
    const raw = (anchor - rect.top) / Math.max(rect.height, 1)
    const clamped = Math.max(0.06, Math.min(1, raw))
    root.style.setProperty('--jp-progress', clamped.toFixed(4))
  }

  function onScroll(): void {
    if (!rafId) {
      rafId = window.requestAnimationFrame(updateProgress)
    }
  }

  const rootObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting && !listening) {
        listening = true
        window.addEventListener('scroll', onScroll, { passive: true })
        updateProgress()
      } else if (!entry.isIntersecting && listening) {
        listening = false
        window.removeEventListener('scroll', onScroll)
      }
    },
    { rootMargin: '120px 0px 120px 0px' },
  )
  rootObserver.observe(root)
  updateProgress()
}
