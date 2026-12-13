/**
 * Lesson reader (Learning plan §6.3, P-L03): step-by-step or full mode,
 * "core only", step rail, progress, a sticky stage that follows the current
 * step, and lazy loading of the widgets present on the page.
 */
import { emit } from './events'
import { lesson as lessonProgress, load, save } from './progress'
import { fmt, strings, type Strings } from './reader-strings'

const loaders: Record<string, () => Promise<unknown>> = {
  'lx-math-lab': () => import('./widgets/math-lab'),
  'lx-quiz': () => import('./widgets/quiz'),
  'lx-vectors': () => import('./widgets/vectors'),
  'lx-lines': () => import('./widgets/lines'),
  'lx-cards': () => import('./widgets/cards'),
  'lx-depth': () => import('./widgets/depth'),
  'lx-predict': () => import('./widgets/predict'),
  'lx-derive': () => import('./widgets/derive'),
  'lx-pylab': () => import('./widgets/pylab'),
  'lx-rowops': () => import('./widgets/rowops'),
  'lx-matrix2d': () => import('./widgets/matrix2d'),
  'lx-exam': () => import('./widgets/exam'),
  'lx-num': () => import('./widgets/tangle'),
  'lx-out': () => import('./widgets/tangle'),
  'lx-plot': () => import('./widgets/plot'),
  'lx-scene': () => import('./widgets/scene'),
  'lx-formula': () => import('./widgets/formula'),
  'lx-matmul': () => import('./widgets/matmul'),
  'lx-cofactor': () => import('./widgets/cofactor'),
  'lx-planes3d': () => import('./widgets/planes3d'),
  'lx-hotspot': () => import('./widgets/hotspot'),
  'lx-brainmap': () => import('./widgets/brainmap'),
  'lx-signal': () => import('./widgets/signal'),
  'lx-lif': () => import('./widgets/lif'),
  'lx-erp': () => import('./widgets/erp'),
  'lx-conceptmap': () => import('./widgets/conceptmap'),
}

function loadWidgets(): void {
  for (const [tag, load] of Object.entries(loaders)) {
    const els = document.querySelectorAll(tag)
    if (!els.length) continue
    if (!('IntersectionObserver' in window)) {
      void load()
      continue
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          void load()
        }
      },
      { rootMargin: '400px' },
    )
    els.forEach((el) => io.observe(el))
  }
}

function solutionSteps(t: Strings): void {
  document
    .querySelectorAll<HTMLDetailsElement>('details[data-steps]')
    .forEach((details) => {
      const items = [
        ...details.querySelectorAll<HTMLLIElement>(':scope > ol.lx-steps > li'),
      ]
      if (items.length < 2) return
      items.forEach((li, i) => (li.hidden = i > 0))
      const bar = document.createElement('div')
      bar.className = 'lx-sol-actions'
      const next = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'lx-btn',
        textContent: t.nextStep,
      })
      const all = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'lx-btn',
        textContent: t.allSteps,
      })
      const done = () => {
        if (items.every((li) => !li.hidden)) next.disabled = all.disabled = true
      }
      next.onclick = () => {
        const li = items.find((x) => x.hidden)
        if (li) li.hidden = false
        done()
      }
      all.onclick = () => {
        items.forEach((li) => (li.hidden = false))
        done()
      }
      bar.append(next, all)
      details.append(bar)
    })
}

function init(root: HTMLElement): void {
  const t = strings()
  const html = document.documentElement
  const key = `${root.dataset.course}/${root.dataset.lesson}`
  const progress = lessonProgress(key)
  const store = load()
  const steps = [...root.querySelectorAll<HTMLElement>('.lx-step')]
  const railItems = [...root.querySelectorAll<HTMLLIElement>('.lx-rail li')]
  const bars = [...root.querySelectorAll<HTMLElement>('.lx-progress span')]
  const stageCol = root.querySelector<HTMLElement>('.lx-stagecol')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const isFa = html.lang === 'fa'

  // Stages move from each step into the sticky column; the newest stage at or
  // before the current step stays visible.
  const stageOf: (HTMLElement | null)[] = steps.map((step) => {
    const stage = step.querySelector<HTMLElement>(':scope .lx-step__stage')
    if (stage && stageCol) stageCol.append(stage)
    return stage
  })

  let mode: 'step' | 'full' = store.prefs.mode ?? 'step'
  let core = store.prefs.core ?? false
  let current = 0
  const labIndices = stageOf.flatMap((s, i) =>
    s?.querySelector('lx-math-lab') ? [i] : [],
  )
  const narrow = matchMedia('(max-width: 900px)')
  function placeLab(): void {
    if (!stageCol) return
    const inline = narrow.matches && mode === 'full'
    const anchors = visible()
    const tails = new Map<HTMLElement, HTMLElement>()
    for (const i of labIndices) {
      const stage = stageOf[i]!
      const step = steps[anchors.find((n) => n >= i) ?? anchors.at(-1) ?? i]
      const anchor = tails.get(step) ?? step
      if (inline && anchor.nextElementSibling !== stage) anchor.after(stage)
      if (!inline && stage.parentElement !== stageCol) stageCol.append(stage)
      tails.set(step, stage)
    }
  }
  if (labIndices.length) narrow.addEventListener('change', placeLab)

  const visible = () =>
    steps
      .map((_, i) => i)
      .filter((i) => !(core && steps[i].dataset.core === '0'))

  function show(i: number, scroll = false): void {
    const vis = visible()
    if (!vis.includes(i)) i = vis.find((k) => k > i) ?? vis[vis.length - 1] ?? 0
    current = i
    if (labIndices.length) placeLab()
    steps.forEach((s, k) => s.classList.toggle('is-current', k === i))
    if (!progress.seen.includes(i)) {
      progress.seen.push(i)
      save()
    }
    emit('step-seen', { lesson: key, step: i }, root)
    railItems.forEach((li, k) => {
      li.classList.toggle('is-current', k === i)
      li.classList.toggle('is-seen', progress.seen.includes(k))
      li.classList.toggle('is-hidden', !vis.includes(k))
      li.querySelector('a')?.toggleAttribute('aria-current', k === i)
    })
    bars.forEach(
      (b, k) =>
        (b.className =
          k === i ? 'is-current' : progress.seen.includes(k) ? 'is-seen' : ''),
    )
    let stage: HTMLElement | null = null
    for (let k = i; k >= 0 && !stage; k--) stage = stageOf[k]
    if (!stage) stage = stageOf.find(Boolean) ?? null
    stageOf.forEach((s) => s?.classList.toggle('is-shown', s === stage))
    const pos = vis.indexOf(i)
    const prev = root.querySelector<HTMLButtonElement>(
      '.lx-stepnav [data-prev]',
    )
    const next = root.querySelector<HTMLButtonElement>(
      '.lx-stepnav [data-next]',
    )
    const count = root.querySelector('.lx-stepnav [data-count]')
    if (prev) prev.disabled = pos <= 0
    if (next)
      next.querySelector('span')!.textContent =
        pos >= vis.length - 1 ? t.toEnd : t.next
    if (count)
      count.textContent = fmt(t.stepOf, {
        i: localNum(pos + 1),
        n: localNum(vis.length),
      })
    html.classList.remove('lx-at-end')
    if (scroll && mode === 'step') {
      const top = root.getBoundingClientRect().top + scrollY - 72
      if (scrollY > top)
        scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' })
    }
  }

  const localNum = (n: number) =>
    isFa ? new Intl.NumberFormat('fa-IR').format(n) : String(n)

  function setMode(next: 'step' | 'full'): void {
    mode = next
    if (labIndices.length) placeLab()
    store.prefs.mode = next
    save()
    html.dataset.lxMode = next
    root
      .querySelectorAll<HTMLButtonElement>('[data-mode]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.mode === next)),
      )
    observe()
  }

  let observer: IntersectionObserver | null = null
  function observe(): void {
    observer?.disconnect()
    if (mode !== 'full') return
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) show(steps.indexOf(e.target as HTMLElement))
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    steps.forEach((s) => observer!.observe(s))
  }

  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(
    (b) =>
      (b.onclick = () => {
        setMode(b.dataset.mode as 'step' | 'full')
        if (mode === 'full')
          steps[current]?.scrollIntoView({
            behavior: reduced ? 'auto' : 'smooth',
          })
      }),
  )
  const coreSwitch = root.querySelector<HTMLButtonElement>('[data-core-switch]')
  if (coreSwitch) {
    coreSwitch.setAttribute('aria-checked', String(core))
    coreSwitch.onclick = () => {
      core = !core
      store.prefs.core = core
      save()
      html.dataset.lxCore = core ? '1' : '0'
      coreSwitch.setAttribute('aria-checked', String(core))
      show(current)
    }
  }
  railItems.forEach((li, i) => {
    const a = li.querySelector('a')
    if (a)
      a.onclick = (e) => {
        if (mode === 'full') return
        e.preventDefault()
        show(i, true)
      }
  })
  root
    .querySelector<HTMLButtonElement>('.lx-stepnav [data-prev]')
    ?.addEventListener('click', () => {
      const vis = visible()
      const p = vis.indexOf(current)
      if (p > 0) show(vis[p - 1], true)
    })
  root
    .querySelector<HTMLButtonElement>('.lx-stepnav [data-next]')
    ?.addEventListener('click', () => {
      const vis = visible()
      const p = vis.indexOf(current)
      if (p < vis.length - 1) show(vis[p + 1], true)
      else {
        html.classList.add('lx-at-end')
        root
          .querySelector('.lx-end')
          ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
      }
    })
  document.addEventListener('keydown', (e) => {
    if (
      mode !== 'step' ||
      (e.target as HTMLElement).closest(
        'input, textarea, select, [role=tab], [contenteditable]',
      )
    )
      return
    const fwd = isFa ? 'ArrowLeft' : 'ArrowRight'
    const back = isFa ? 'ArrowRight' : 'ArrowLeft'
    if (e.key === fwd)
      root.querySelector<HTMLButtonElement>('.lx-stepnav [data-next]')?.click()
    if (e.key === back)
      root.querySelector<HTMLButtonElement>('.lx-stepnav [data-prev]')?.click()
  })
  const finish = root.querySelector<HTMLButtonElement>('[data-finish]')
  const finished = root.querySelector('[data-finished]')
  if (finish) {
    if (progress.done && finished) finished.textContent = t.finished
    finish.onclick = () => {
      emit('lesson-done', { lesson: key }, root)
      progress.done = true
      progress.seen = steps.map((_, i) => i)
      save()
      if (finished) finished.textContent = t.finished
      show(current)
    }
  }

  html.dataset.lxCore = core ? '1' : '0'
  const hashStep = steps.findIndex((s) => `#${s.id}` === location.hash)
  setMode(mode)
  show(hashStep >= 0 ? hashStep : 0)
  solutionSteps(t)
}

const root = document.querySelector<HTMLElement>('[data-lx-lesson]')
if (root) init(root)
loadWidgets()
