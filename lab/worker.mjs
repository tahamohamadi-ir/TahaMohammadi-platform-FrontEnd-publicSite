/** One Pyodide interpreter. Killing this worker is how a run is stopped. */
import { loadPyodide } from './vendor/pyodide/314.0.8/pyodide.mjs'

const ready = loadPyodide()

self.onmessage = async ({ data: { id, code, limit } }) => {
  let py
  try {
    py = await ready
  } catch (error) {
    self.postMessage({ type: 'fatal', id, text: String(error) })
    return
  }
  // Stop posting past the limit, so a printing loop cannot flood the host.
  let sent = 0
  let truncated = false
  const post = (stream, text) => {
    if (sent >= limit) {
      truncated = true
      return
    }
    sent += text.length
    self.postMessage({ type: 'out', id, stream, text })
  }
  // Raw writer: the batched one keeps a last line that has no newline.
  const write = (stream) => {
    const decoder = new TextDecoder()
    return {
      isatty: true,
      write: (bytes) => {
        post(stream, decoder.decode(bytes, { stream: true }))
        return bytes.length
      },
    }
  }
  py.setStdout(write('stdout'))
  py.setStderr(write('stderr'))

  const globals = py.globals.get('dict')()
  globals.set('__name__', '__main__')
  self.postMessage({ type: 'running', id })
  let ok = true
  try {
    await py.runPythonAsync(code, { globals })
  } catch (error) {
    ok = false
    post('stderr', String(error.message ?? error))
  } finally {
    try {
      py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()')
    } catch {
      // Learner code may have replaced the streams.
    }
    globals.destroy()
  }
  self.postMessage({ type: 'done', id, ok, truncated })
}
