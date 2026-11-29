/** Sections fade up once as they enter the view. Content stays visible when
 * this script, IntersectionObserver or motion is unavailable, and a timeout
 * reveals everything if the observer never fires. */
export function initReveal(): void {
  const targets = Array.from(
    document.querySelectorAll<HTMLElement>('.pg-section:not(.is-in)'),
  )
  if (
    targets.length === 0 ||
    typeof IntersectionObserver === 'undefined' ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return
  }
  document.documentElement.classList.add('reveal-on')
  const show = (el: Element): void => el.classList.add('is-in')
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          show(entry.target)
          observer.unobserve(entry.target)
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  )
  targets.forEach((el) => observer.observe(el))
  window.setTimeout(() => targets.forEach(show), 4000)
}
