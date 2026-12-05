/**
 * Build-time content gateway. Every loader reads the public API through
 * `publicFetch`, so a slow or unreachable API cannot turn the whole site into
 * "Content unavailable": when the live read fails (network error, timeout or
 * 5xx) the last saved copy of that response is served from `content-snapshot/`.
 *
 * A live 404 is never replaced by a snapshot (it means "not published"),
 * except for `/api/v1/pages/*`, which a backend that predates the pages API
 * does not serve at all. Refresh the snapshot with `npm run snapshot:refresh`. Set
 * `PUBLIC_CONTENT_SNAPSHOT_DIR` to another folder to ignore it (for example
 * to test the honest empty states).
 */

import { buildPublicApiUrl } from './resolve-url'

const TIMEOUT_MS = 10_000

/** '/api/v1/site/en?x=1' -> 'api__v1__site__en.json' */
export function snapshotFileName(path: string): string {
  return (
    path
      .replace(/^\/+/, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '')
      .replace(/\//g, '__') + '.json'
  )
}

export function snapshotMode(): boolean {
  return String(import.meta.env.PUBLIC_CONTENT_SOURCE ?? 'live') === 'snapshot'
}

async function readSnapshot(path: string): Promise<Response | null> {
  try {
    const { readFile } = await import('node:fs/promises')
    const { join } = await import('node:path')
    const text = await readFile(
      join(
        process.cwd(),
        String(
          import.meta.env.PUBLIC_CONTENT_SNAPSHOT_DIR ?? 'content-snapshot',
        ),
        snapshotFileName(path),
      ),
      'utf8',
    )
    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Content-Source': 'snapshot',
      },
    })
  } catch {
    return null
  }
}

function mayFallBackOn404(path: string): boolean {
  return path.startsWith('/api/v1/pages/')
}

function isProductionLearningFetch(path: string): boolean {
  return (
    import.meta.env.PUBLIC_STRICT_LEARNING_BUILD === '1' &&
    (path.startsWith('/api/courses/') || path.startsWith('/api/v1/lessons/'))
  )
}

async function liveResponse(
  path: string,
  init: RequestInit,
  timeout: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    return await fetch(buildPublicApiUrl(path), {
      ...init,
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

/** Drop-in for `fetch(buildPublicApiUrl(path), init)` with snapshot fallback. */
export async function publicFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  if (snapshotMode()) {
    return (
      (await readSnapshot(path)) ??
      new Response('{}', {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    )
  }
  if (isProductionLearningFetch(path)) {
    // Use authoritative content for production course routes, not a stale
    // snapshot that might omit lessons. The image verifier checks that the
    // live list actually made it into the build before production is touched.
    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await liveResponse(path, init, 30_000)
        if (
          attempt === 1 ||
          (response.status < 500 && response.status !== 429)
        ) {
          return response
        }
        await response.body?.cancel()
      } catch (error) {
        if (attempt === 1) throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 600))
    }
  }
  try {
    const response = await liveResponse(path, init, TIMEOUT_MS)
    if (
      response.status < 500 &&
      !(response.status === 404 && mayFallBackOn404(path))
    ) {
      return response
    }
    return (await readSnapshot(path)) ?? response
  } catch (error) {
    const snapshot = await readSnapshot(path)
    if (snapshot) return snapshot
    throw error
  }
}
