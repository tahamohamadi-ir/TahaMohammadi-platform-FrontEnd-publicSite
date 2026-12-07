/**
 * Python lab runner (docs: PYLAB-PHASE1-PLAN). Runs inside a hidden iframe on
 * the isolated lab origin and owns one Pyodide worker. The lesson page sends
 * ping/run/stop; everything it gets back is plain text and flags.
 */
const SITE = 'https://tahamohamadi.ir'
const LOCAL = ['127.0.0.1', 'localhost']
const MAX_OUTPUT = 65536
const MAX_CODE = 20000

function isAllowed(origin) {
  if (origin === SITE) return true
  if (!LOCAL.includes(location.hostname)) return false
  try {
    return LOCAL.includes(new URL(origin).hostname)
  } catch {
    return false
  }
}

let worker = null
let run = null // { id, origin, timeoutMs, timer, started, sent, truncated }

const send = (origin, message) =>
  window.parent.postMessage({ v: 1, ...message }, origin)

function finish(message) {
  if (!run) return
  clearTimeout(run.timer)
  send(run.origin, { id: run.id, ...message })
  run = null
}

function kill(reason) {
  worker?.terminate()
  worker = null
  finish({ type: 'stopped', reason })
}

function output(stream, text) {
  const room = MAX_OUTPUT - run.sent
  if (text.length > room) run.truncated = true
  if (room <= 0) return
  const part = text.slice(0, room)
  run.sent += part.length
  send(run.origin, { type: 'out', id: run.id, stream, text: part })
}

function onWorker({ data }) {
  if (!run || data?.id !== run.id) return
  if (data.type === 'running') {
    // The time limit covers the learner's code, not the first download.
    run.started = performance.now()
    run.timer = setTimeout(() => kill('timeout'), run.timeoutMs)
    send(run.origin, { type: 'status', id: run.id, stage: 'running' })
  } else if (data.type === 'out') {
    output(data.stream === 'stderr' ? 'stderr' : 'stdout', String(data.text))
  } else if (data.type === 'done') {
    finish({
      type: 'done',
      ok: data.ok === true,
      ms: Math.round(performance.now() - run.started),
      truncated: run.truncated || data.truncated === true,
    })
  } else if (data.type === 'fatal') {
    kill('crash')
  }
}

function start(origin, { id, code, timeoutMs }) {
  if (run || typeof id !== 'string' || typeof code !== 'string') return
  if (code.length > MAX_CODE) return
  run = {
    id,
    origin,
    timeoutMs: Math.min(30000, Math.max(1000, Number(timeoutMs) || 10000)),
    timer: 0,
    started: 0,
    sent: 0,
    truncated: false,
  }
  send(origin, { type: 'status', id, stage: 'loading' })
  if (!worker) {
    worker = new Worker('./worker.mjs', { type: 'module' })
    worker.onmessage = onWorker
    worker.onerror = () => kill('crash')
  }
  worker.postMessage({ id, code, limit: MAX_OUTPUT })
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || !isAllowed(event.origin)) return
  const data = event.data
  if (data?.v !== 1) return
  if (data.type === 'ping') send(event.origin, { type: 'ready' })
  else if (data.type === 'run') start(event.origin, data)
  else if (data.type === 'stop' && run) kill('user')
})
