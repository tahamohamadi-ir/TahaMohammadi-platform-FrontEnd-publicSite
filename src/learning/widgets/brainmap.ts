/** <lx-brainmap>: explore a brain atlas or find regions in it (Learning v2 P6-07). */
import { emit, lessonKey } from '../events'
import { lesson as lessonProgress, save } from '../progress'
import { fmt, num, strings } from '../reader-strings'
import { phase, player, reducedMotion } from './motion'

interface Data {
  id: string
  mode: 'explore' | 'quiz'
  answers: string[][]
  tags: string[]
  flow?: boolean
  measure?: boolean
  model3d?: boolean
  labels?: Record<string, string>
}

/** The 3D model's parts; the brainstem stands for whichever stem part is listed. */
const PARTS3D = [
  'frontal',
  'parietal',
  'temporal',
  'occipital',
  'cerebellum',
  'brainstem',
]
const STEM = ['pons', 'midbrain', 'medulla']

const SVGNS = 'http://www.w3.org/2000/svg'

interface Track {
  path: SVGPathElement
  len: number
  stage: number
  cls: string
}

class LxBrainmap extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let cfg: Data
    try {
      cfg = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const t = strings()
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')!
    const regions = [
      ...this.querySelectorAll<SVGGElement>('.lx-bm__fig g[data-region]'),
    ]
    this.classList.add('is-live')
    this.motion(cfg)
    for (const g of regions) {
      g.setAttribute('tabindex', '0')
      g.setAttribute('role', 'button')
      const name =
        g.querySelector('title')?.textContent ||
        g.querySelector('text')?.textContent ||
        ''
      if (name) g.setAttribute('aria-label', name)
    }
    const pick = (handler: (g: SVGGElement) => void) => {
      for (const g of regions) {
        g.addEventListener('click', () => handler(g))
        g.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          handler(g)
        })
      }
    }

    if (cfg.mode === 'explore') {
      status.textContent = t.bmPick
      const notes = [
        ...this.querySelectorAll<HTMLElement>('.lx-bm__note[data-note]'),
      ]
      pick((g) => {
        const id = g.dataset.region
        regions.forEach((r) => r.classList.toggle('is-on', r === g))
        notes.forEach((n) => n.classList.toggle('is-on', n.dataset.note === id))
        status.textContent = ''
      })
      return
    }

    const items = [...this.querySelectorAll<HTMLLIElement>('.lx-bm__qs > li')]
    let n = 0
    let tries = 0
    let done = false
    const show = () => {
      items.forEach((li, i) => li.classList.toggle('is-on', i === n))
      status.textContent = fmt(t.bmStep, {
        n: num(n + 1),
        m: num(items.length),
      })
      status.classList.remove('is-ok')
    }
    show()
    pick((g) => {
      if (done) return
      const id = g.dataset.region ?? ''
      const want = cfg.answers[n] ?? []
      tries++
      regions.forEach((r) => r.classList.remove('is-bad'))
      if (!want.includes(id)) {
        g.classList.add('is-bad')
        status.textContent = t.bmWrong
        this.record(false, tries, cfg)
        return
      }
      regions
        .filter((r) => want.includes(r.dataset.region ?? ''))
        .forEach((r) => r.classList.add('is-ok', 'is-named'))
      const li = items[n]
      li.classList.add('is-done')
      li.querySelector<HTMLDetailsElement>('details')!.open = true
      n++
      if (n < items.length) {
        show()
        status.textContent = `${t.bmRight} ${fmt(t.bmStep, { n: num(n + 1), m: num(items.length) })}`
        return
      }
      done = true
      items.forEach((x) => x.classList.add('is-on'))
      status.textContent = t.bmDone
      status.classList.add('is-ok')
      this.record(true, tries, cfg)
    })
  }

  /** Pull-apart toggle, signals along the arrows, the 10–20 tape. */
  private motion(cfg: Data): void {
    const t = strings()
    const svg = this.querySelector<SVGSVGElement>('.lx-bm__svg')
    const fig = this.querySelector<HTMLElement>('.lx-bm__fig')
    if (!svg || !fig) return
    const tools = document.createElement('div')
    tools.className = 'lx-bm__tools'
    let view3d: import('./brain3d').Viewer | null = null
    if (svg.classList.contains('has-explode')) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'lx-play'
      const set = (on: boolean) => {
        svg.classList.toggle('is-exploded', on)
        for (const el of svg.querySelectorAll<SVGElement>('[data-ex]')) {
          const [x, y] = (el.dataset.ex ?? '0 0').split(' ')
          el.style.transform = on ? `translate(${x}px, ${y}px)` : ''
        }
        b.textContent = on ? t.bmAssemble : t.bmExplode
        b.setAttribute('aria-pressed', String(on))
        view3d?.explode(on)
      }
      b.addEventListener('click', () =>
        set(!svg.classList.contains('is-exploded')),
      )
      // A figure drawn pulled apart (the deep view) starts whole and comes
      // apart the first time it scrolls into view.
      const open = svg.classList.contains('is-exploded')
      if (open && !reducedMotion() && 'IntersectionObserver' in window) {
        set(false)
        const io = new IntersectionObserver(
          (es) => {
            if (!es.some((e) => e.isIntersecting)) return
            io.disconnect()
            window.setTimeout(() => set(true), 500)
          },
          { threshold: 0.5 },
        )
        io.observe(svg)
      } else set(open)
      tools.append(b)
    }
    if (cfg.model3d) this.model3d(cfg, svg, fig, tools, (v) => (view3d = v))
    if (cfg.measure) this.measure(svg, tools)
    else if (cfg.flow) this.flow(svg, tools)
    if (tools.childElementCount) fig.after(tools)
  }

  /** deep: a button swaps the drawing for a 3D model, loaded only then. */
  private model3d(
    cfg: Data,
    svg: SVGSVGElement,
    fig: HTMLElement,
    tools: HTMLElement,
    keep: (v: import('./brain3d').Viewer | null) => void,
  ): void {
    if (
      typeof DecompressionStream === 'undefined' ||
      !('WebGLRenderingContext' in window)
    )
      return
    const t = strings()
    const labels = cfg.labels ?? {}
    const stem = STEM.find((id) => labels[id])
    const regionOf = (part: string) => (part === 'brainstem' ? stem : part)
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'lx-play lx-bm__3d'
    b.textContent = t.bm3d
    b.setAttribute('aria-pressed', 'false')
    const box = document.createElement('div')
    box.className = 'lx-b3'
    box.hidden = true
    const note = document.createElement('p')
    note.className = 'lx-b3__credit'
    note.hidden = true
    note.innerHTML =
      `${t.bm3dHint} ${t.bm3dCredit}: <span dir="ltr">“<a href="https://sketchfab.com/3d-models/brain-diagram-4a8c8a85ec3243f4bfed6017b468460a" rel="noopener">Brain Diagram</a>” by Aeceus, ` +
      `<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license">CC BY 4.0</a></span>`
    fig.append(box)
    fig.after(note)
    let viewer: import('./brain3d').Viewer | null = null
    let loading = false
    const status = this.querySelector<HTMLElement>(':scope > .lx-status')
    const show = (on: boolean) => {
      fig.classList.toggle('is-3d', on)
      box.hidden = !on
      note.hidden = !on
      b.textContent = on ? t.bm2d : t.bm3d
      b.setAttribute('aria-pressed', String(on))
    }
    b.addEventListener('click', async () => {
      if (fig.classList.contains('is-3d')) return show(false)
      if (viewer) return show(true)
      if (loading) return
      loading = true
      b.disabled = true
      if (status) status.textContent = t.bm3dLoading
      show(true)
      try {
        const m = await import('./brain3d')
        viewer = await m.mount(
          box,
          PARTS3D.map((id) => ({
            id,
            label: id === 'brainstem' ? t.bmStem : (labels[id] ?? ''),
          })),
          {
            reduced: reducedMotion(),
            onPick: (part) => {
              const id = regionOf(part)
              const g = id
                ? this.querySelector<SVGGElement>(
                    `.lx-bm__fig g[data-region="${id}"]`,
                  )
                : null
              g?.dispatchEvent(new MouseEvent('click'))
              if (cfg.mode === 'explore') viewer?.select(g ? part : null)
            },
          },
        )
        keep(viewer)
        viewer.explode(svg.classList.contains('is-exploded'))
        if (status) status.textContent = ''
      } catch {
        show(false)
        b.hidden = true
        if (status) status.textContent = t.bm3dFail
      } finally {
        loading = false
        b.disabled = false
      }
    })
    tools.append(b)
  }

  private flow(svg: SVGSVGElement, tools: HTMLElement): void {
    const tracks: Track[] = []
    for (const p of svg.querySelectorAll<SVGPathElement>(
      '.lx-bm__arrow path, .lx-bm__route',
    )) {
      const owner = p.closest<SVGElement>('[data-stage]') ?? p
      tracks.push({
        path: p,
        len: p.getTotalLength(),
        stage: Number(owner.dataset.stage ?? 0),
        cls: p.classList.contains('lx-bm__route--2')
          ? 'is-eye2'
          : p.classList.contains('lx-bm__route--1')
            ? 'is-eye1'
            : '',
      })
    }
    if (!tracks.length) return
    const g = document.createElementNS(SVGNS, 'g')
    g.setAttribute('class', 'lx-bm__pulses')
    g.setAttribute('aria-hidden', 'true')
    const dots = tracks.map((tr) =>
      [0, 0.12, 0.24].map((lag) => {
        const c = document.createElementNS(SVGNS, 'circle')
        c.setAttribute('r', lag ? '2.6' : '3.6')
        if (tr.cls) c.setAttribute('class', tr.cls)
        c.style.opacity = '0'
        g.append(c)
        return { c, lag }
      }),
    )
    svg.append(g)
    const D = 1.3
    const stages = Math.max(...tracks.map((x) => x.stage)) + 1
    const cycle = stages * D + 0.7
    player(this, tools, {
      loop: true,
      frame: (s) => {
        const tc = s % cycle
        tracks.forEach((tr, i) => {
          const u = (tc - tr.stage * D) / D
          for (const { c, lag } of dots[i]) {
            const v = u - lag
            if (v < 0 || v > 1) {
              c.style.opacity = '0'
              continue
            }
            const pt = tr.path.getPointAtLength(v * tr.len)
            c.setAttribute('cx', pt.x.toFixed(1))
            c.setAttribute('cy', pt.y.toFixed(1))
            c.style.opacity = String(lag ? 0.55 : 1)
          }
        })
        return s < cycle * 6
      },
      done: () => dots.flat().forEach(({ c }) => (c.style.opacity = '0')),
    })
  }

  private measure(svg: SVGSVGElement, tools: HTMLElement): void {
    const tapes = [...svg.querySelectorAll<SVGPathElement>('.lx-bm__tape')]
    const pct = [...svg.querySelectorAll<SVGTextElement>('.lx-bm__pct')]
    const sites = [...svg.querySelectorAll<SVGGElement>('g[data-region]')]
    const lens = tapes.map((p) => p.getTotalLength())
    const clear = () => {
      tapes.forEach((p) => {
        p.style.strokeDasharray = ''
        p.style.strokeDashoffset = ''
      })
      ;[...pct, ...sites].forEach((el) => (el.style.opacity = ''))
    }
    player(this, tools, {
      frame: (s) => {
        const k = [phase(s, 0.2, 2.2), phase(s, 2.4, 4.2)]
        tapes.forEach((p, i) => {
          p.style.strokeDasharray = `${lens[i]}`
          p.style.strokeDashoffset = `${lens[i] * (1 - k[i])}`
        })
        for (const el of pct) {
          const i = Number(el.dataset.i)
          const line = i < 6 ? 0 : 1
          el.style.opacity = k[line] > ((i % 6) + 0.6) / 6 ? '1' : '0'
        }
        sites.forEach((g, i) => {
          g.style.opacity = String(phase(s, 4.4 + i * 0.07, 4.7 + i * 0.07))
        })
        return s < 6.4
      },
      done: clear,
    })
  }

  private record(ok: boolean, tries: number, cfg: Data): void {
    const key = lessonKey(this)
    emit(
      'quiz-answered',
      { lesson: key, id: cfg.id, ok, tries, type: 'brainmap', tags: cfg.tags },
      this,
    )
    if (!key) return
    const p = lessonProgress(key)
    p.quiz[cfg.id] = {
      ok,
      tries: (p.quiz[cfg.id]?.tries ?? 0) + 1,
      at: Date.now(),
    }
    save()
  }
}

if (!customElements.get('lx-brainmap'))
  customElements.define('lx-brainmap', LxBrainmap)
