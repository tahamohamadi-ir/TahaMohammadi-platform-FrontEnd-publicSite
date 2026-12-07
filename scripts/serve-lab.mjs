// Serve dist/_lab on its own origin for local work and tests, with the same
// Content-Security-Policy as production (frame-ancestors is local here).
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist/_lab')
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.zip': 'application/zip',
}

export function labServer({
  frameAncestors = 'http://127.0.0.1:* http://localhost:*',
} = {}) {
  const csp = [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "connect-src 'self'",
    `frame-ancestors ${frameAncestors}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
  return createServer((request, response) => {
    const path = decodeURIComponent(request.url.split('?')[0])
    const file = join(root, path === '/' ? 'index.html' : path)
    const found =
      file.startsWith(root + sep) &&
      statSync(file, { throwIfNoEntry: false })?.isFile()
    response.writeHead(found ? 200 : 404, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
    })
    if (found) createReadStream(file).pipe(response)
    else response.end()
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.LAB_PORT ?? 4322)
  labServer().listen(port, '127.0.0.1', () =>
    console.log(`lab runner on http://127.0.0.1:${port}`),
  )
}
