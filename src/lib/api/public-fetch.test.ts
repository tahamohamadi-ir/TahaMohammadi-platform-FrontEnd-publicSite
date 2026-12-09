import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  frozenFileName,
  publicFetch,
  resetPublicFetchMemo,
  snapshotFileName,
} from './public-fetch'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  resetPublicFetchMemo()
})

describe('snapshotFileName', () => {
  it('maps an API path to one flat file name', () => {
    expect(snapshotFileName('/api/v1/site/en')).toBe('api__v1__site__en.json')
    expect(snapshotFileName('/api/projects/fa/?page=2')).toBe(
      'api__projects__fa.json',
    )
  })
})

describe('publicFetch', () => {
  it('returns the live response when the API answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"live":true}')),
    )
    const response = await publicFetch('/api/site')
    expect(await response.json()).toEqual({ live: true })
  })

  it('keeps a live 404 for ordinary paths', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 404 })),
    )
    expect((await publicFetch('/api/projects/en/missing')).status).toBe(404)
  })

  it('rethrows a network failure when there is no snapshot', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(publicFetch('/api/definitely-not-saved')).rejects.toThrow(
      'offline',
    )
  })

  it('retries a transient course failure in a production learning build', async () => {
    vi.stubEnv('PUBLIC_STRICT_LEARNING_BUILD', '1')
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 429 }))
      .mockResolvedValueOnce(new Response('{"live":true}'))
    vi.stubGlobal('fetch', fetchSpy)
    expect(await (await publicFetch('/api/courses/en')).json()).toEqual({
      live: true,
    })
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('never retries or replaces a publication 404 in a learning build', async () => {
    vi.stubEnv('PUBLIC_STRICT_LEARNING_BUILD', '1')
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 404 }))
    vi.stubGlobal('fetch', fetchSpy)
    expect(
      (await publicFetch('/api/v1/lessons/en/course/missing')).status,
    ).toBe(404)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('answers 404 in snapshot mode when the file is missing', async () => {
    vi.stubEnv('PUBLIC_CONTENT_SOURCE', 'snapshot')
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect((await publicFetch('/api/definitely-not-saved')).status).toBe(404)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('publicFetch in a production build', () => {
  it('fetches each API path once and serves the same answer after that', async () => {
    vi.stubEnv('PROD', true)
    const fetchSpy = vi
      .fn()
      .mockImplementation(async () => new Response('{"n":1}'))
    vi.stubGlobal('fetch', fetchSpy)
    const [a, b] = await Promise.all([
      publicFetch('/api/courses/en/calculus'),
      publicFetch('/api/courses/en/calculus'),
    ])
    const c = await publicFetch('/api/courses/en/calculus')
    expect(await a.json()).toEqual({ n: 1 })
    expect(await b.json()).toEqual({ n: 1 })
    expect(await c.json()).toEqual({ n: 1 })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('does not keep a failed request', async () => {
    vi.stubEnv('PROD', true)
    const fetchSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response('{"ok":true}'))
    vi.stubGlobal('fetch', fetchSpy)
    await expect(publicFetch('/api/not-in-snapshot')).rejects.toThrow('offline')
    expect(await (await publicFetch('/api/not-in-snapshot')).json()).toEqual({
      ok: true,
    })
  })

  it('does not cache outside a production build', async () => {
    const fetchSpy = vi.fn().mockImplementation(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetchSpy)
    await publicFetch('/api/site')
    await publicFetch('/api/site')
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('writes each successful answer to CONTENT_FREEZE_DIR for the verifier', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'freeze-'))
    try {
      vi.stubEnv('CONTENT_FREEZE_DIR', dir)
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async () => new Response('{"items":[]}')),
      )
      const path = '/api/v1/lessons/fa?course=information-theory'
      await publicFetch(path)
      const saved = JSON.parse(
        await readFile(join(dir, await frozenFileName(path)), 'utf8'),
      )
      expect(saved).toEqual({ path, status: 200, body: '{"items":[]}' })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('frozenFileName', () => {
  it('keeps the query string, so paged and filtered lists stay apart', async () => {
    const first = await frozenFileName('/api/courses/fa?page=1')
    expect(first).not.toBe(await frozenFileName('/api/courses/fa?page=2'))
    expect(first).toMatch(/^[0-9a-f]{40}\.json$/)
  })
})
