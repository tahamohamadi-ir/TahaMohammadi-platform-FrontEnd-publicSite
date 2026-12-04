/**
 * Account-backed progress sync (backend ADR-0012, `/api/account/progress`).
 *
 * The anonymous code sync (`src/learning/sync.ts`) is untouched and stays the
 * path for a reader with no account. This module is the same contract against
 * the signed-in member's own document: pull, merge, push, and on a stale
 * revision take the server's copy in and try again rather than overwrite it.
 *
 * Only one of the two transports runs on a page: a signed-in member syncs to
 * their account, so progress never lands in two places and disagrees.
 */
import { emit } from '../learning/events'
import { load, mergeIn, normalize, onSave } from '../learning/progress'
import { sig } from '../learning/sync'
import { call, me } from './api'

const PULL_EVERY = 60_000
const PUSH_DELAY = 4_000

export type SyncResult = 'ok' | 'bad' | 'busy' | 'offline'

interface Known {
  rev: number
  /** Fingerprint of the document the server holds at `rev`. */
  sig: string
  at: number
}

let known: Known | null = null

/** Merge a server copy into local progress; returns its fingerprint. */
function absorb(data: unknown): string {
  const other = normalize(data)
  if (!other) return ''
  const before = sig(load())
  mergeIn(other)
  if (sig(load()) !== before) emit('game-changed', {})
  return sig(other)
}

// One request at a time, so a pull and an upload never race.
let chain: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.catch(() => undefined)
  return next
}

function push(): Promise<SyncResult> {
  return serial(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!known) return 'bad'
      const data = load()
      const mine = sig(data)
      if (mine === known.sig) {
        known = { ...known, at: Date.now() }
        return 'ok'
      }
      const reply = await call<{ rev?: number; data?: unknown }>(
        'PUT',
        '/progress',
        { data, rev: known.rev },
      )
      if (reply.ok && typeof reply.body.rev === 'number') {
        known = { rev: reply.body.rev, sig: mine, at: Date.now() }
        return 'ok'
      }
      if (reply.status === 409 && typeof reply.body.rev === 'number') {
        // Another device wrote first: take its progress in, then try again.
        known = {
          rev: reply.body.rev,
          sig: absorb(reply.body.data),
          at: Date.now(),
        }
        continue
      }
      if (reply.status === 401 || reply.status === 403) {
        known = null
        return 'bad'
      }
      return reply.status === 429 ? 'busy' : 'offline'
    }
    return 'busy'
  })
}

/** Pull the account's document, merge it in, and upload the result. */
export function syncNow(): Promise<SyncResult> {
  return serial(async (): Promise<SyncResult> => {
    const reply = await call<{ rev?: number; data?: unknown }>(
      'GET',
      '/progress',
    )
    if (!reply.ok || typeof reply.body.rev !== 'number') {
      if (reply.status === 401 || reply.status === 403) known = null
      return reply.status === 429 ? 'busy' : 'offline'
    }
    const theirs =
      known && reply.body.rev === known.rev
        ? known.sig
        : absorb(reply.body.data)
    known = { rev: reply.body.rev, sig: theirs, at: Date.now() }
    return 'ok'
  }).then((result) => (result === 'ok' ? push() : result))
}

let started = false
let timer: ReturnType<typeof setTimeout> | undefined

/**
 * Start account sync if someone is signed in; resolves to whether it took over.
 * A learning page falls back to the anonymous code sync when this is false.
 */
export async function startAccountSync(): Promise<boolean> {
  if (started) return known !== null
  const session = await me()
  if (!session || session.account.state !== 'active') return false
  started = true
  known = { rev: 0, sig: '', at: 0 }
  onSave(() => {
    if (!known) return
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
  if (Date.now() - known.at > PULL_EVERY) await syncNow()
  return true
}
