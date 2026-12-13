// Education index: show one subject's courses, or all of them. Without scripts
// every course stays visible. The choice lives in `?subject=` so it can be shared.

const group = document.querySelector<HTMLElement>('[data-subject-filters]')
if (group) {
  const buttons = [
    ...group.querySelectorAll<HTMLButtonElement>('[data-subject-filter]'),
  ]
  const subjects = [
    ...document.querySelectorAll<HTMLElement>('.lx-ccard[data-subject]'),
  ]
  const sections = [
    ...document.querySelectorAll<HTMLElement>('[data-subject-section]'),
  ]
  const known = new Set(buttons.map((b) => b.dataset.subjectFilter))

  const status = group.querySelector('[role="status"]')
  const show = (id: string) => {
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(b.dataset.subjectFilter === id))
    }
    for (const s of subjects) {
      s.hidden = id !== 'all' && s.dataset.subject !== id
    }
    for (const section of sections) {
      section.hidden = !section.querySelector(
        '.lx-ccard[data-subject]:not([hidden])',
      )
    }
  }

  for (const b of buttons) {
    b.addEventListener('click', () => {
      const id = b.dataset.subjectFilter ?? 'all'
      show(id)
      if (status) {
        const label = b.textContent?.trim().replace(/\s+/g, ' ')
        status.textContent = document.documentElement.lang.startsWith('fa')
          ? `دوره‌های نمایش‌داده‌شده، ${label}`
          : `Courses shown, ${label}`
      }
      const url = new URL(location.href)
      if (id === 'all') url.searchParams.delete('subject')
      else url.searchParams.set('subject', id)
      url.hash = ''
      history.replaceState(history.state, '', url)
    })
  }

  group.hidden = false
  const asked = new URLSearchParams(location.search).get('subject')
  show(asked && known.has(asked) ? asked : 'all')
}

// Account data is fetched after hydration and never written to static HTML.
async function showProgress() {
  const cards = document.querySelectorAll<HTMLElement>('[data-course-progress]')
  if (!cards.length) return
  const { me, progressDetail } = await import('../account/api')
  if (!(await me())?.account) return
  const result = await progressDetail()
  if (!result.ok) return
  const locale = document.documentElement.lang.split('-')[0]
  for (const card of cards) {
    const entry = result.body.courses.find(
      (c) =>
        c.courseSlug === card.dataset.courseProgress &&
        c.locale === locale &&
        c.state !== 'archived',
    )
    if (!entry || !Number.isFinite(entry.percentComplete)) continue
    const percent = Math.max(0, Math.min(100, entry.percentComplete))
    const bar = card.querySelector('progress')
    const text = card.querySelector('span')
    if (!bar || !text) continue
    bar.value = percent
    text.textContent = new Intl.NumberFormat(locale, {
      style: 'percent',
    }).format(percent / 100)
    card.hidden = false
  }
}
void showProgress().catch(() => {
  /* The public catalog remains usable offline. */
})
