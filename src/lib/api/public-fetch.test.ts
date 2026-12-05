import { afterEach, describe, expect, it, vi } from 'vitest'

import { publicFetch, snapshotFileName } from './public-fetch'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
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
