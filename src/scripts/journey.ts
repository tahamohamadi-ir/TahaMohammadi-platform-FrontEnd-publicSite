/** Turns the journey list into a stepper with one stage in view at a time.
 * Without this script every stage is visible as a plain list. Reduced motion:
 * no auto-advance and no drawing. Auto-advance stops at the first interaction. */
const ADVANCE_MS = 6500

export function initJourney(root: HTMLElement): void {
  const list = root.querySelector<HTMLElement>('.jp__stages')
  const stages = Array.from(root.querySelectorAll<HTMLElement>('.jp-stage'))
  if (!list || stages.length < 2) return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  // The static list becomes a group of tab panels only after enhancement.
  list.setAttribute('role', 'presentation')
  const steps = document.createElement('div')
  steps.className = 'jp__steps'
  steps.setAttribute('role', 'tablist')
  const buttons = stages.map((stage, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'jp-step'
    button.setAttribute('role', 'tab')
    const label = document.createElement('span')
    label.className = 'jp-step__label'
    label.textContent = stage.dataset.label ?? ''
    const period = document.createElement('span')
    period.className = 'jp-step__period pg-label'
    period.textContent = stage.dataset.period ?? ''
    button.append(label, period)
    stage.setAttribute('role', 'tabpanel')
    stage.id = stage.id || `jp-stage-${i}`
    button.id = `${stage.id}-tab`
    stage.setAttribute('aria-labelledby', button.id)
    button.setAttribute('aria-controls', stage.id)
    steps.append(button)
    return button
  })
  root.prepend(steps)
  root.classList.add('jp--live')

  let current = -1
  let timer = 0
  let touched = false
  let visible = true

  function show(index: number): void {
    if (index === current) return
    current = index
    stages.forEach((stage, i) => {
      const on = i === index
      stage.classList.toggle('is-active', on)
      stage.hidden = !on
    })
    buttons.forEach((button, i) => {
      const on = i === index
      button.setAttribute('aria-selected', String(on))
      button.tabIndex = on ? 0 : -1
      button.classList.toggle('is-past', i < index)
    })
    root.style.setProperty('--jp-progress', String(index / (stages.length - 1)))
  }

  function schedule(): void {
    clearTimeout(timer)
    if (reduced || touched) return
    timer = window.setTimeout(() => {
      if (visible && !touched) show((current + 1) % stages.length)
      schedule()
    }, ADVANCE_MS)
  }

  function choose(index: number, focus = false): void {
    touched = true
    clearTimeout(timer)
    show(index)
    if (focus) buttons[index].focus()
  }

  buttons.forEach((button, i) =>
    button.addEventListener('click', () => choose(i)),
  )
  steps.addEventListener('keydown', (event) => {
    const keys: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    }
    if (event.key === 'Home') choose(0, true)
    else if (event.key === 'End') choose(stages.length - 1, true)
    else if (event.key in keys) {
      event.preventDefault()
      choose((current + keys[event.key] + stages.length) % stages.length, true)
    }
  })
  root.addEventListener('pointerenter', () => {
    touched = true
    clearTimeout(timer)
  })
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
  }).observe(root)

  show(0)
  schedule()
}
