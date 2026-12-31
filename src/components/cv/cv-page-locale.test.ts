import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CvPage from '../../pages/[locale]/cv/index.astro'
import { fetchCvPageModel } from '../../lib/cv-content'

const summaries: Record<string, string> = {
  fa: 'خلاصهٔ رزومهٔ فارسی',
  en: 'English resume summary',
}

function resume(locale: string) {
  return {
    variant: 'academic',
    locale,
    title: `CV ${locale}`,
    updatedAt: '2026-12-20T00:00:00Z',
    data: { summary: summaries[locale] },
  }
}

/** A CMS that has a resume only for the locales in `published`. */
function stubCms(published: string[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const locale = String(input).match(/\/api\/v1\/cv\/(fa|en)$/)?.[1]
      if (!locale) return new Response('{}', { status: 404 })
      return Response.json(published.includes(locale) ? [resume(locale)] : [])
    }),
  )
}

async function renderPage(locale: 'fa' | 'en') {
  const container = await AstroContainer.create()
  return container.renderToString(
    CvPage as Parameters<typeof container.renderToString>[0],
    {
      params: { locale },
      request: new Request(`https://tahamohamadi.ir/${locale}/cv/`),
    },
  )
}

describe('CV page locale', () => {
  beforeEach(() => stubCms(['fa', 'en']))
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['fa', 'en'],
    ['en', 'fa'],
  ] as const)('shows the %s resume and not the %s one', async (own, other) => {
    const html = await renderPage(own)
    expect(html).toContain(summaries[own])
    expect(html).not.toContain(summaries[other])
  })

  it('does not fall back to the other language when a locale has no resume', async () => {
    stubCms(['en'])
    expect(await fetchCvPageModel('fa')).toEqual({ status: 'unavailable' })
    const html = await renderPage('fa')
    expect(html).not.toContain(summaries.en)
    expect(html).toContain('data-state-variant="unavailable"')
  })

  it('links the other language only when that language has a resume', async () => {
    expect(await renderPage('en')).toContain('hreflang="fa"')
    stubCms(['en'])
    expect(await renderPage('en')).not.toContain('hreflang="fa"')
    expect(await renderPage('fa')).toContain('hreflang="en"')
  })
})
