import { afterEach, describe, expect, it, vi } from 'vitest'

/** In-memory stand-in for /api/learning/sync with the backend's rules. */
function fakeServer() {
  const rows = new Map<string, { data: unknown; rev: number }>()
  let n = 0
  const reply = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status })
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const code = url.split('/api/learning/sync')[1]?.replace('/', '') ?? ''
    const body = init.body ? JSON.parse(String(init.body)) : {}
    const row = rows.get(code)
    switch (init.method) {
      case 'POST': {
        const c = `ABCDEFGHJKM${'23456789'[++n % 8]}`
        rows.set(c, { data: body.data, rev: 1 })
        return reply(201, { code: c, rev: 1 })
      }
      case 'GET':
        return row
          ? reply(200, { code, rev: row.rev, data: row.data })
          : reply(404, { error: 'NOT_FOUND' })
      case 'PUT':
        if (!row) return reply(404, { error: 'NOT_FOUND' })
        if (body.rev !== row.rev)
          return reply(409, { code, rev: row.rev, data: row.data })
        row.data = body.data
        row.rev += 1
        return reply(200, { code, rev: row.rev })
      case 'DELETE':
        rows.delete(code)
        return reply(204)
    }
    return reply(405)
  })
  return { rows, fetch }
}

function storage(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

/** A browser: its own storage and its own copy of the modules. */
async function device() {
  const ls = storage()
  vi.stubGlobal('localStorage', ls)
  vi.resetModules()
  const progress = await import('./progress')
  const sync = await import('./sync')
  return {
    ls,
    progress,
    sync,
    /** Run code "on" this device (it sees its own storage). */
    async on<T>(fn: () => T | Promise<T>): Promise<T> {
      vi.stubGlobal('localStorage', ls)
      return fn()
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sync codes', () => {
  it('reads codes the way people type them', async () => {
    const { sync } = await device()
    expect(sync.normalizeCode('abcd-efgh-jkmn')).toBe('ABCDEFGHJKMN')
    expect(sync.normalizeCode(' ABCD EFGH ۲۳۴۵ ')).toBe('ABCDEFGH2345')
    expect(sync.normalizeCode('ABCDEFGHIJKL')).toBeNull()
    expect(sync.normalizeCode('ABC')).toBeNull()
    expect(sync.formatCode('ABCDEFGH2345')).toBe('ABCD-EFGH-2345')
  })
})

describe('two devices', () => {
  it('merge progress instead of overwriting each other', async () => {
    const server = fakeServer()
    vi.stubGlobal('fetch', server.fetch)
    vi.stubGlobal('document', new EventTarget())

    const a = await device()
    await a.on(() => {
      a.progress.lesson('ela/one').done = true
      a.progress.save()
    })
    expect(await a.on(() => a.sync.createCode())).toBe('ok')
    const code = (await a.on(() => a.sync.syncState()))!.code

    const b = await device()
    await b.on(() => {
      b.progress.lesson('ela/two').seen.push(0, 1)
      b.progress.save()
    })
    expect(await b.on(() => b.sync.linkCode(code.toLowerCase()))).toBe('ok')
    await b.on(() => {
      expect(b.progress.load().lessons['ela/one'].done).toBe(true)
      expect(b.progress.load().lessons['ela/two'].seen).toEqual([0, 1])
    })
    // B uploaded the merged copy as revision 2.
    expect(server.rows.get(code)?.rev).toBe(2)

    // A changes something while it still thinks the server is at rev 1.
    await a.on(() => {
      a.progress.lesson('ela/three').done = true
      a.progress.save()
    })
    expect(await a.on(() => a.sync.syncNow())).toBe('ok')
    await a.on(() => {
      const l = a.progress.load().lessons
      expect(l['ela/two'].seen).toEqual([0, 1])
      expect(l['ela/three'].done).toBe(true)
    })
    const stored = server.rows.get(code)!
    expect(stored.rev).toBe(3)
    expect(Object.keys((stored.data as { lessons: object }).lessons)).toEqual(
      expect.arrayContaining(['ela/one', 'ela/two', 'ela/three']),
    )

    // A delayed upload from B that lost the race gets 409, merges, retries.
    vi.useFakeTimers()
    vi.stubGlobal('addEventListener', vi.fn())
    await b.on(() => {
      b.sync.startSync()
      b.progress.lesson('ela/four').done = true
      b.progress.save() // schedules B's upload in 4 s, still based on rev 2
    })
    await a.on(async () => {
      a.progress.lesson('ela/five').done = true
      a.progress.save()
      expect(await a.sync.syncNow()).toBe('ok') // server moves to rev 4
    })
    const methods = () => server.fetch.mock.calls.map(([, i]) => i?.method)
    const before = methods().length
    await b.on(() => vi.advanceTimersByTimeAsync(5_000))
    vi.useRealTimers()
    expect(methods().slice(before)).toEqual(['PUT', 'PUT']) // 409, then 200
    await b.on(() => {
      expect(b.progress.load().lessons['ela/five'].done).toBe(true)
    })
    const last = server.rows.get(code)!.data as { lessons: object }
    expect(Object.keys(last.lessons)).toEqual(
      expect.arrayContaining(['ela/four', 'ela/five']),
    )

    // Nothing changed: a sync is a single GET.
    const quiet = server.fetch.mock.calls.length
    expect(await b.on(() => b.sync.syncNow())).toBe('ok')
    expect(server.fetch.mock.calls.length - quiet).toBe(1)
  })

  it('reports bad and deleted codes and stops syncing', async () => {
    const server = fakeServer()
    vi.stubGlobal('fetch', server.fetch)
    vi.stubGlobal('document', new EventTarget())
    const a = await device()
    expect(await a.on(() => a.sync.linkCode('nope'))).toBe('bad')
    expect(await a.on(() => a.sync.linkCode('ABCD-EFGH-2345'))).toBe('gone')
    expect(await a.on(() => a.sync.createCode())).toBe('ok')
    expect(await a.on(() => a.sync.unlink(true))).toBe('ok')
    expect(server.rows.size).toBe(0)
    expect(await a.on(() => a.sync.syncState())).toBeNull()
  })

  it('keeps local progress when the network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      }),
    )
    vi.stubGlobal('document', new EventTarget())
    const a = await device()
    await a.on(() => {
      a.progress.lesson('ela/one').done = true
      a.progress.save()
    })
    expect(await a.on(() => a.sync.createCode())).toBe('offline')
    await a.on(() => {
      expect(a.progress.load().lessons['ela/one'].done).toBe(true)
      expect(a.sync.syncState()).toBeNull()
    })
  })
})
