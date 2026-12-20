import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cardRecords } from '../../lib/pages-content'
import { cleanViews, panelMarkup } from '../../lib/visual/q2v'

const LABELS = {
  checked: 'Validated read-only',
  note: 'Illustrative data',
  reachable: 'reachable',
  blocked: 'blocked',
  outOfReach: 'out of reach',
  live: 'live',
  noData: 'no data',
  flagged: 'flagged',
}

describe('Landing V4.1 helpers', () => {
  it('cardRecords preserves optional coverUrl, status, and year safely', () => {
    const out = cardRecords([
      {
        family: 'project',
        slug: 'pars-sql-vtd-edge',
        title: 'PARS-SQL',
        summary: 'Local Persian Text-to-SQL.',
        coverUrl: '/media/pars.webp',
        status: 'draft',
        year: '2026',
      },
      {
        family: 'project',
        slug: 'bad-url',
        title: 'Bad URL',
        summary: 'Unsafe cover rejected.',
        coverUrl: 'javascript:alert(1)',
      },
    ])
    expect(out).toHaveLength(2)
    expect(out[0].coverUrl).toBe('/media/pars.webp')
    expect(out[0].status).toBe('draft')
    expect(out[0].year).toBe('2026')
    expect(out[1].coverUrl).toBeUndefined()
  })

  it('q2v cleanViews keeps safe project links and drops unsafe URLs', () => {
    const views = cleanViews([
      {
        tab: 'SQL',
        question: 'Average sleep?',
        sql: 'SELECT 1',
        kind: 'bars',
        url: '/en/projects/pars-sql-vtd-edge/',
        urlLabel: 'Inspect PARS-SQL',
      },
      {
        tab: 'Unsafe',
        question: 'Bad?',
        sql: 'SELECT 2',
        kind: 'band',
        url: 'javascript:void(0)',
      },
    ])
    expect(views).toHaveLength(2)
    expect(views[0].url).toBe('/en/projects/pars-sql-vtd-edge/')
    expect(views[0].urlLabel).toBe('Inspect PARS-SQL')
    expect(views[1].url).toBeUndefined()

    const html = panelMarkup(views, LABELS, 0)
    expect(html).toContain('class="q2v__project-link"')
    expect(html).toContain('href="/en/projects/pars-sql-vtd-edge/"')
    expect(html).toContain('Inspect PARS-SQL')

    const htmlHidden = panelMarkup(views, LABELS, 1)
    expect(htmlHidden).toContain('<a class="q2v__project-link" hidden></a>')
  })

  it('JourneyPath renders an illustrated scroll timeline with no hidden stages', () => {
    const src = readFileSync(
      new URL('./JourneyPath.astro', import.meta.url),
      'utf8',
    )
    expect(src).toContain('class="jp-timeline"')
    expect(src).toContain('class="jp-spine"')
    expect(src).toContain('class="jp-art"')
    expect(src).toContain('class="jp-node"')
    expect(src).toContain('jp-card--current')
    expect(src).toContain('initJourneyTimeline')
    expect(src).not.toContain('.hidden')
    expect(src).not.toMatch(/\b(?<!aria-)hidden\b/)
  })

  it('base.css avoids justifying list items and PublicationsList localizes labels', () => {
    const baseCss = readFileSync(
      new URL('../../styles/base.css', import.meta.url),
      'utf8',
    )
    expect(baseCss).not.toMatch(/main\s+p,\s*main\s+li\s*\{[^}]*justify/)

    const pubs = readFileSync(
      new URL('./PublicationsList.astro', import.meta.url),
      'utf8',
    )
    expect(pubs).toContain('familyLabel(record.family)')
    expect(pubs).toContain('انتشار علمی')
  })

  it('Wave B adds book cover artwork, projects filters, and styled blog search', () => {
    const cover = readFileSync(
      new URL('./primitives/ProjectDiagramCover.astro', import.meta.url),
      'utf8',
    )
    expect(cover).toContain("kind === 'book'")
    expect(cover).toContain('dg-dots-${kind}-${slugKey}')

    const projects = readFileSync(
      new URL('../projects/ProjectsPageContent.astro', import.meta.url),
      'utf8',
    )
    expect(projects).toContain('data-projects-filter')
    expect(projects).toContain('ProjectDiagramCover')

    const pfCss = readFileSync(
      new URL('../../styles/page-families.css', import.meta.url),
      'utf8',
    )
    expect(pfCss).toMatch(/\.writing-page__search\s*\{[^}]*border:/)
  })

  it('Wave C deduplicates research systems and balances education grid', () => {
    const research = readFileSync(
      new URL('../research/ResearchPageContent.astro', import.meta.url),
      'utf8',
    )
    expect(research).toContain('distinctSystems')
    expect(research).toContain('topicSlugs')

    const teaching = readFileSync(
      new URL('../teaching/TeachingPageContent.astro', import.meta.url),
      'utf8',
    )
    expect(teaching).toContain('lx-roadmap-companion')
    expect(teaching).toContain('teaching-page__talks-grid')
  })
})
