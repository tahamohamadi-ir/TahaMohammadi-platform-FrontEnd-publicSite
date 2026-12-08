// Education index: show one subject's courses, or all of them. Without scripts
// every course stays visible. The choice lives in `?subject=` so it can be shared.

const group = document.querySelector<HTMLElement>('[data-subject-filters]')
if (group) {
  const buttons = [
    ...group.querySelectorAll<HTMLButtonElement>('[data-subject-filter]'),
  ]
  const subjects = [...document.querySelectorAll<HTMLElement>('[data-subject]')]
  const sections = [
    ...document.querySelectorAll<HTMLElement>('[data-subject-section]'),
  ]
  const known = new Set(buttons.map((b) => b.dataset.subjectFilter))

  const show = (id: string) => {
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(b.dataset.subjectFilter === id))
    }
    for (const s of subjects) {
      s.hidden = id !== 'all' && s.dataset.subject !== id
    }
    for (const section of sections) {
      section.hidden = !section.querySelector('[data-subject]:not([hidden])')
    }
  }

  for (const b of buttons) {
    b.addEventListener('click', () => {
      const id = b.dataset.subjectFilter ?? 'all'
      show(id)
      const url = new URL(location.href)
      if (id === 'all') url.searchParams.delete('subject')
      else url.searchParams.set('subject', id)
      url.hash = ''
      history.replaceState(history.state, '', url)
    })
  }

  const asked = new URLSearchParams(location.search).get('subject')
  show(asked && known.has(asked) ? asked : 'all')
}
