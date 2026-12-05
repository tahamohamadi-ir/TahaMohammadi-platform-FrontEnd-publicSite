/** Inline a chapter x-ray SVG the first time its panel opens (P5-04). */
export function mountXray(): void {
  document
    .querySelectorAll<HTMLDetailsElement>('details[data-xray-src]')
    .forEach((d) => {
      let loaded = false
      d.addEventListener('toggle', () => {
        if (!d.open || loaded) return
        loaded = true
        const body = d.querySelector<HTMLElement>('[data-xray-body]')
        if (!body) return
        d.setAttribute('aria-busy', 'true')
        fetch(d.dataset.xraySrc ?? '')
          .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
          .then((svg) => {
            if (svg.trimStart().startsWith('<svg')) body.innerHTML = svg
          })
          .catch(() => {
            loaded = false
          })
          .finally(() => d.removeAttribute('aria-busy'))
      })
    })
}
