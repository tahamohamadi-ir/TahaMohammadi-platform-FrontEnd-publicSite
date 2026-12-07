/**
 * <lx-pylab>: edit and run a lesson's Python. The code runs in a hidden iframe
 * on the isolated lab origin (lab/host.js); this page only exchanges text with
 * it. Without PUBLIC_LAB_ORIGIN the server-rendered code and reference output
 * stay as they are.
 */
import { fmt, num, strings } from '../reader-strings'
import { labOrigin, parseLabMessage, type LabMessage } from './pylab-model'

const ORIGIN = labOrigin(import.meta.env.PUBLIC_LAB_ORIGIN)
const READY_MS = 30_000

type Listener = (message: LabMessage) => void

// One runner per page; one run at a time.
let frame: HTMLIFrameElement | null = null
let ready: Promise<void> | null = null
let listener: Listener | null = null
let serial = 0
const labs = new Set<LxPylab>()

function post(message: object): void {
  frame?.contentWindow?.postMessage({ v: 1, ...message }, ORIGIN)
}

function connect(): Promise<void> {
  if (ready) return ready
  ready = new Promise<void>((resolve, reject) => {
    const el = document.createElement('iframe')
    el.hidden = true
    el.title = 'Python'
    el.setAttribute('sandbox', 'allow-scripts allow-same-origin')
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== ORIGIN || event.source !== el.contentWindow) return
      const message = parseLabMessage(event.data)
      if (!message) return
      if (message.type === 'ready') {
        clearTimeout(timer)
        resolve()
      } else listener?.(message)
    }
    const timer = setTimeout(() => {
      removeEventListener('message', onMessage)
      el.remove()
      frame = null
      ready = null
      reject(new Error('lab runner did not answer'))
    }, READY_MS)
    addEventListener('message', onMessage)
    el.onload = () => post({ type: 'ping' })
    el.src = `${ORIGIN}/index.html`
    frame = el
    document.body.append(el)
  })
  return ready
}

const button = (label: string, primary = false): HTMLButtonElement =>
  Object.assign(document.createElement('button'), {
    type: 'button',
    className: primary ? 'lx-btn lx-btn--primary' : 'lx-btn',
    textContent: label,
  })

class LxPylab extends HTMLElement {
  private run = button('', true)
  private stop = button('')
  private cancelled = false

  connectedCallback(): void {
    if (this.dataset.ready) return
    const pre = this.querySelector<HTMLElement>('.lx-pylab__code')
    if (!ORIGIN || !pre || typeof WebAssembly !== 'object' || !window.Worker)
      return
    this.dataset.ready = '1'
    const t = strings()
    const initial = pre.textContent?.replace(/\n$/, '') ?? ''

    const editor = document.createElement('textarea')
    editor.className = 'lx-pylab__code lx-pylab__editor'
    editor.dir = 'ltr'
    editor.spellcheck = false
    editor.setAttribute('autocapitalize', 'off')
    editor.setAttribute('autocomplete', 'off')
    editor.setAttribute(
      'aria-label',
      this.querySelector('.lx-pylab__title')?.textContent ?? 'Python',
    )
    editor.value = initial
    editor.rows = Math.min(24, initial.split('\n').length + 1)
    pre.replaceWith(editor)

    this.run.textContent = t.pylabRun
    this.stop.textContent = t.pylabStop
    this.stop.hidden = true
    const reset = button(t.pylabReset)
    const status = document.createElement('span')
    status.className = 'lx-pylab__status'
    status.setAttribute('aria-live', 'polite')
    const bar = document.createElement('div')
    bar.className = 'lx-pylab__ctl'
    bar.append(this.run, this.stop, reset, status)
    const output = document.createElement('pre')
    output.className = 'lx-pylab__output'
    output.dir = 'ltr'
    output.tabIndex = 0
    output.setAttribute('role', 'region')
    output.setAttribute('aria-label', t.pylabOutput)
    output.hidden = true
    // Names the learner's own output apart from the reference one below.
    const label = document.createElement('p')
    label.className = 'lx-pylab__label'
    label.textContent = t.pylabOutput
    label.hidden = true
    editor.after(bar, label, output)

    const start = async () => {
      if (this.run.disabled) return
      labs.forEach((lab) => (lab.run.disabled = true))
      this.stop.hidden = false
      this.cancelled = false
      output.textContent = ''
      output.hidden = label.hidden = true
      status.textContent = t.pylabLoading
      const id = `r${++serial}`
      const done = (text: string) => {
        listener = null
        labs.forEach((lab) => (lab.run.disabled = false))
        this.stop.hidden = true
        status.textContent = text
      }
      this.stop.onclick = () => {
        this.cancelled = true
        post({ type: 'stop' })
        done(t.pylabStopped)
      }
      try {
        await connect()
      } catch {
        if (!this.cancelled) done(t.pylabFailed)
        return
      }
      if (this.cancelled) return
      this.stop.onclick = () => post({ type: 'stop' })
      listener = (message) => {
        if (message.type === 'ready' || message.id !== id) return
        if (message.type === 'status') {
          status.textContent =
            message.stage === 'running' ? t.pylabRunning : t.pylabLoading
        } else if (message.type === 'out') {
          const part = document.createElement('span')
          if (message.stream === 'stderr') part.className = 'is-error'
          part.textContent = message.text
          output.append(part)
          output.hidden = label.hidden = false
        } else if (message.type === 'done') {
          const time = fmt(t.pylabDone, { s: num(message.ms / 1000) })
          done(message.truncated ? `${time} ${t.pylabTruncated}` : time)
        } else {
          done(
            message.reason === 'timeout'
              ? t.pylabTimeout
              : message.reason === 'user'
                ? t.pylabStopped
                : t.pylabFailed,
          )
        }
      }
      post({
        type: 'run',
        id,
        code: editor.value,
        timeoutMs: Number(this.dataset.timeout) * 1000,
      })
    }

    this.run.onclick = () => void start()
    reset.onclick = () => {
      editor.value = initial
      editor.focus()
    }
    editor.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        void start()
      }
    })
    labs.add(this)
    this.classList.add('is-live')
  }
}

if (!customElements.get('lx-pylab')) customElements.define('lx-pylab', LxPylab)
