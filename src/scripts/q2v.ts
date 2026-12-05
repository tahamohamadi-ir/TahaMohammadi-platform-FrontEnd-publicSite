/** Browser enhancement for the question panel (see src/lib/visual/q2v.ts).
 * The build already printed the first view; this adds tabs, typing, the live
 * EEG and robot-arm views, the hover readout and a slow auto-rotation that
 * stops for good at the first interaction. Reduced motion: no typing, no loops. */
import {
  ARM,
  H,
  PAD,
  W,
  axesMarkup,
  cleanViews,
  eegPath,
  marksMarkup,
  paintSql,
  seriesFor,
  solveArm,
  sx,
  sy,
  type PanelLabels,
  type QuestionView,
} from '../lib/visual/q2v'

const ROTATE_MS = 7000

export function initQuestionPanel(root: HTMLElement): void {
  let views: QuestionView[] = []
  let labels: PanelLabels
  try {
    views = cleanViews(JSON.parse(root.dataset.views ?? '[]'))
    labels = JSON.parse(root.dataset.labels ?? '{}') as PanelLabels
  } catch {
    return
  }
  const tabs = root.querySelector<HTMLElement>('.q2v__tabs')
  const question = root.querySelector<HTMLElement>('.q2v__question')
  const sql = root.querySelector<HTMLElement>('.q2v__sql')
  const svg = root.querySelector<SVGSVGElement>('svg')
  const readout = root.querySelector<HTMLElement>('.q2v__readout')
  if (!tabs || !question || !sql || !svg || !readout || views.length < 2) return

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let timer = 0
  let raf = 0
  let current = 0
  let touched = false
  let target: { x: number; y: number } | null = null

  function live(time: number): void {
    const view = views[current]
    const t = time / 1000
    if (view.kind === 'eeg') {
      svg!
        .querySelectorAll('.c-eeg')
        .forEach((path, channel) => path.setAttribute('d', eegPath(channel, t)))
    }
    if (view.kind === 'arm') {
      const tx = target ? target.x : 318 + Math.cos(t * 0.6) * 86
      const ty = target ? target.y : 128 + Math.sin(t * 0.6) * 70
      const k = solveArm(tx, ty)
      const link = svg!.querySelector('.r-link')
      const elbow = svg!.querySelector('.r-elbow')
      if (link && elbow) {
        link.setAttribute(
          'points',
          `${ARM.bx},${ARM.by} ${k.ex.toFixed(1)},${k.ey.toFixed(1)} ${k.px.toFixed(1)},${k.py.toFixed(1)}`,
        )
        elbow.setAttribute('cx', String(k.ex))
        elbow.setAttribute('cy', String(k.ey))
        svg!.querySelectorAll('.r-target, .r-target-dot').forEach((el) => {
          el.setAttribute('cx', String(tx))
          el.setAttribute('cy', String(ty))
        })
        svg!.classList.toggle('is-blocked', k.blocked || k.far)
        readout!.textContent = `θ1 ${k.t1}° · θ2 ${k.t2}° · ${k.far ? labels.outOfReach : k.blocked ? labels.blocked : labels.reachable}`
      }
    }
    if (view.kind === 'eeg' || view.kind === 'arm')
      raf = requestAnimationFrame(live)
  }

  function show(index: number): void {
    current = index
    clearTimeout(timer)
    cancelAnimationFrame(raf)
    target = null
    readout!.textContent = ''
    const view = views[index]
    svg!.classList.remove('is-blocked')
    svg!.classList.toggle('is-arm', view.kind === 'arm')
    Array.from(tabs!.children).forEach((b, i) =>
      b.setAttribute('aria-selected', String(i === index)),
    )
    question!.dir = view.rtl ? 'rtl' : 'ltr'
    svg!.setAttribute('aria-label', view.question)
    const finish = (): void => {
      question!.textContent = view.question
      sql!.innerHTML = paintSql(view.sql)
      svg!.classList.toggle('is-live', !reduced)
      svg!.innerHTML = axesMarkup(view.kind) + marksMarkup(view.kind)
      if (view.kind === 'eeg') readout!.textContent = labels.live
      if (!reduced && (view.kind === 'eeg' || view.kind === 'arm'))
        raf = requestAnimationFrame(live)
    }
    if (reduced) {
      finish()
      return
    }
    sql!.textContent = ''
    svg!.classList.remove('is-live')
    svg!.innerHTML = axesMarkup(view.kind)
    let i = 0
    const type = (): void => {
      i += 2
      question!.textContent = view.question.slice(0, i)
      const caret = document.createElement('span')
      caret.className = 'q2v__caret'
      question!.append(caret)
      timer = window.setTimeout(
        i < view.question.length ? type : finish,
        i < view.question.length ? 28 : 320,
      )
    }
    type()
  }

  tabs.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('.q2v__tab')
    if (!button) return
    touched = true
    show(Array.from(tabs.children).indexOf(button))
  })
  root.addEventListener('pointerenter', () => {
    touched = true
  })
  if (!reduced) {
    const auto = window.setInterval(() => {
      if (touched || !root.isConnected) {
        clearInterval(auto)
        return
      }
      show((current + 1) % views.length)
    }, ROTATE_MS)
  }

  svg.addEventListener('pointermove', (event) => {
    const view = views[current]
    const box = svg.getBoundingClientRect()
    if (view.kind === 'arm') {
      target = {
        x: ((event.clientX - box.left) / box.width) * W,
        y: ((event.clientY - box.top) / box.height) * H,
      }
      if (reduced) live(0)
      return
    }
    if (view.kind === 'eeg') return
    const cross = svg.querySelector('.c-cross')
    const dot = svg.querySelector('.c-dot')
    if (!cross || !dot) return
    const s = seriesFor(view.kind)
    const n = s.points.length
    const u =
      (((event.clientX - box.left) / box.width) * W - PAD.l) /
      (W - PAD.l - PAD.r)
    const i = Math.min(
      n - 1,
      Math.max(
        0,
        view.kind === 'bars' ? Math.floor(u * n) : Math.round(u * (n - 1)),
      ),
    )
    const p = s.points[i]
    const name = s.labels ? s.labels[i] : `d${i + 1}`
    readout.textContent =
      p.v === null
        ? `${name} · ${labels.noData}`
        : `${name} · ${p.v.toFixed(1)}${view.unit ?? ''}${p.flag ? ` · ${labels.flagged}` : ''}`
    const x =
      view.kind === 'bars'
        ? PAD.l + ((i + 0.5) * (W - PAD.l - PAD.r)) / n
        : sx(i, n)
    cross.setAttribute('x1', String(x))
    cross.setAttribute('x2', String(x))
    cross.setAttribute('visibility', 'visible')
    if (p.v === null) dot.setAttribute('visibility', 'hidden')
    else {
      dot.setAttribute('cx', String(x))
      dot.setAttribute('cy', String(sy(p.v, s)))
      dot.setAttribute('visibility', 'visible')
    }
  })
  svg.addEventListener('pointerleave', () => {
    const view = views[current]
    if (view.kind === 'arm') {
      target = null
      return
    }
    if (view.kind === 'eeg') return
    readout.textContent = ''
    svg.querySelector('.c-cross')?.setAttribute('visibility', 'hidden')
    svg.querySelector('.c-dot')?.setAttribute('visibility', 'hidden')
  })
}
