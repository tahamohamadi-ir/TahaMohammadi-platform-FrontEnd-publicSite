/**
 * Progress sync across devices (Learning v2 P6-06). Progress stays in this
 * browser; once the reader creates or enters a code, a copy is kept on the
 * server under that code. Every change is uploaded a few seconds later, and
 * each learning page pulls the server copy (at most once a minute) and merges
 * it in. The server refuses an upload made from an old revision and returns
 * its copy instead, so two devices merge rather than overwrite each other.
 * Never throws; network failures leave local progress untouched.
 */
import { emit } from './events'
import { load, mergeIn, normalize, onSave, type LxStore } from './progress'

const KEY = 'lx:sync'
const API = '/api/learning/sync'
const PULL_EVERY = 60_000
const PUSH_DELAY = 4_000
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const CODE_RE = new RegExp(`^[${ALPHABET}]{12}$`)

export interface SyncState {
  code: string
  /** Server revision this browser last saw. */
  rev: number
  /** Fingerprint of the progress the server holds at `rev`. */
  sig: string
  /** When this browser last talked to the server (ms). */
  at: number
}

export type SyncResult = 'ok' | 'bad' | 'gone' | 'busy' | 'offline'

/** Accept dashes, spaces, lower case and Persian or Arabic digits. */
export function normalizeCode(raw: string): string | null {
  const code = raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s-]/g, '')
    .toUpperCase()
  return CODE_RE.test(code) ? code : null
}

export const formatCode = (code: string): string =>
  code.match(/.{1,4}/g)?.join('-') ?? code

/** Cheap fingerprint, enough to tell whether progress changed. */
export function sig(store: LxStore): string {
  const text = JSON.stringify(store)
  let h = 5381
  for (let i = 0; i < text.length; i++)
    h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return `${text.length}:${(h >>> 0).toString(36)}`
}

export function syncState(): SyncState | null {
  try {
    const st = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SyncState
    return st && CODE_RE.test(st.code) && Number.isInteger(st.rev) ? st : null
  } catch {
    return null
  }
}

function write(st: SyncState | null): void {
  try {
    if (st) localStorage.setItem(KEY, JSON.stringify(st))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage blocked: sync simply stays off */
  }
}

interface Reply {
  status: number
  body: { code?: string; rev?: number; data?: unknown }
}

async function call(
  method: string,
  path = '',
  body?: unknown,
): Promise<Reply | null> {
  try {
    const text = body === undefined ? undefined : JSON.stringify(body)
    const r = await fetch(API + path, {
      method,
      headers: text ? { 'content-type': 'application/json' } : {},
      body: text,
      cache: 'no-store',
      credentials: 'omit',
      keepalive: !!text && text.length < 60_000,
    })
    const json = r.status === 204 ? {} : await r.json().catch(() => ({}))
    return { status: r.status, body: json as Reply['body'] }
  } catch {
    return null
  }
}

const failure = (r: Reply | null): SyncResult =>
  !r
    ? 'offline'
    : r.status === 404
      ? 'gone'
      : r.status === 429
        ? 'busy'
        : 'offline'

/** Merge a server copy into local progress; true if anything changed. */
function absorb(data: unknown): string {
  const other = normalize(data)
  if (!other) return ''
  const before = sig(load())
  mergeIn(other)
  if (sig(load()) !== before) emit('game-changed', {})
  return sig(other)
}

// One request chain at a time, so a pull and an upload never race.
let chain: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.catch(() => undefined)
  return next
}

/** Upload local progress if it differs from the server copy. */
function push(): Promise<SyncResult> {
  return serial(async () => {
    for (let i = 0; i < 3; i++) {
      const st = syncState()
      if (!st) return 'bad'
      const data = load()
      const mine = sig(data)
      if (mine === st.sig) {
        write({ ...st, at: Date.now() })
        return 'ok'
      }
      const r = await call('PUT', `/${st.code}`, { data, rev: st.rev })
      if (r?.status === 200 && typeof r.body.rev === 'number') {
        write({ ...st, rev: r.body.rev, sig: mine, at: Date.now() })
        return 'ok'
      }
      if (r?.status === 409 && typeof r.body.rev === 'number') {
        // Another device wrote first: take its progress in, then try again.
        const theirs = absorb(r.body.data)
        write({ ...st, rev: r.body.rev, sig: theirs })
        continue
      }
      if (r?.status === 404) write(null)
      return failure(r)
    }
    return 'busy'
  })
}

/** Pull the server copy, merge it in, and upload the result if needed. */
export function syncNow(): Promise<SyncResult> {
  return serial(async (): Promise<SyncResult> => {
    const st = syncState()
    if (!st) return 'bad'
    const r = await call('GET', `/${st.code}`)
    if (r?.status !== 200 || typeof r.body.rev !== 'number') {
      if (r?.status === 404) write(null)
      return failure(r)
    }
    const theirs = r.body.rev === st.rev ? st.sig : absorb(r.body.data)
    write({ ...st, rev: r.body.rev, sig: theirs, at: Date.now() })
    return 'ok'
  }).then((res) => (res === 'ok' ? push() : res))
}

/** Store this browser's progress under a new code. */
export function createCode(): Promise<SyncResult> {
  return serial(async () => {
    const data = load()
    const r = await call('POST', '', { data })
    if (r?.status !== 201 || !r.body.code || typeof r.body.rev !== 'number')
      return failure(r)
    write({
      code: r.body.code,
      rev: r.body.rev,
      sig: sig(data),
      at: Date.now(),
    })
    return 'ok'
  })
}

/** Connect this browser to an existing code and merge both sides. */
export async function linkCode(raw: string): Promise<SyncResult> {
  const code = normalizeCode(raw)
  if (!code) return 'bad'
  const r = await serial(() => call('GET', `/${code}`))
  if (r?.status !== 200 || typeof r.body.rev !== 'number') return failure(r)
  const theirs = absorb(r.body.data)
  write({ code, rev: r.body.rev, sig: theirs, at: Date.now() })
  return push()
}

/** Stop syncing here; with `server`, also delete the copy for every device. */
export async function unlink(server: boolean): Promise<SyncResult> {
  const st = syncState()
  write(null)
  if (!server || !st) return 'ok'
  const r = await serial(() => call('DELETE', `/${st.code}`))
  return r?.status === 204 || r?.status === 404 ? 'ok' : failure(r)
}

let started = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Called once per learning page: pull now and then, upload after saves. */
export function startSync(): void {
  if (started) return
  started = true
  onSave(() => {
    if (!syncState()) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void push()
    }, PUSH_DELAY)
  })
  addEventListener('pagehide', () => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    void push()
  })
  const st = syncState()
  if (st && Date.now() - st.at > PULL_EVERY) void syncNow()
}
