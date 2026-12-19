/** Public pages: ordered sections served by GET /api/v1/pages/{locale}/{slug}.
 * Every visible string comes from the section settings, so the owner edits
 * all of it in the admin page builder. Missing or unpublished pages are null. */

import { publicFetch } from './api/public-fetch'
import { localePath, type Locale } from './navigation'

export interface PageSection {
  type: string
  settings: Record<string, unknown>
}

export interface PageDocument {
  slug: string
  locale: string
  title: string
  updatedAt?: string
  meta?: {
    seoTitle?: string
    seoDescription?: string
    socialImage?: { url?: string } | null
  }
  sections: PageSection[]
}

export async function fetchPage(
  locale: Locale,
  slug: string,
): Promise<PageDocument | null> {
  try {
    const response = await publicFetch(`/api/v1/pages/${locale}/${slug}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const page = (await response.json()) as PageDocument
    return page?.locale === locale && Array.isArray(page.sections) ? page : null
  } catch {
    return null
  }
}

export async function listPageSlugs(locale: Locale): Promise<string[]> {
  try {
    const response = await publicFetch(`/api/v1/pages/${locale}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return []
    const items = (await response.json()) as { slug?: string }[]
    return Array.isArray(items)
      ? items.map((item) => item.slug ?? '').filter(Boolean)
      : []
  } catch {
    return []
  }
}

/** A trimmed string, or ''. */
export const str = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : ''

export function list<T = Record<string, unknown>>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

/** Non-empty lines of a textarea value. */
export function lines(value: unknown): string[] {
  return str(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

/** Blank-line separated paragraphs of a textarea value. */
export function paragraphs(value: unknown): string[] {
  return str(value)
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
}

/** Only site-relative or http(s) links are ever rendered. */
export function safeHref(value: unknown): string {
  const url = str(value)
  if (!url) return ''
  if (url.startsWith('/') && !url.startsWith('//')) return url
  return /^https?:\/\//i.test(url) ? url : ''
}

const FAMILY_SEGMENT: Record<string, string> = {
  project: 'projects',
  publication: 'publications',
  article: 'blog',
  book: 'books',
  talk: 'talks',
  researchtopic: 'research',
  creativework: 'creative',
  course: 'education',
}

export interface CardRecord {
  family: string
  slug: string
  title: string
  summary: string
  coverUrl?: string
  status?: string
  year?: string
}

/** Records the pages API returned, keeping only those with a title and slug. */
export function cardRecords(value: unknown): CardRecord[] {
  return list<Record<string, unknown>>(value)
    .map((item) => {
      const coverUrl = safeHref(item.coverUrl) || undefined
      const status = str(item.status) || undefined
      const year = str(item.year) || undefined
      return {
        family: str(item.family),
        slug: str(item.slug),
        title: str(item.title),
        summary: str(item.summary),
        ...(coverUrl ? { coverUrl } : {}),
        ...(status ? { status } : {}),
        ...(year ? { year } : {}),
      }
    })
    .filter((item) => item.title && item.slug && item.family in FAMILY_SEGMENT)
}

export function recordHref(locale: Locale, record: CardRecord): string {
  return localePath(locale, `${FAMILY_SEGMENT[record.family]}/${record.slug}`)
}

/** Split a headline around its accent phrase (kept only if it occurs once). */
export function splitAccent(
  title: string,
  accent: string,
): { before: string; accent: string; after: string } | null {
  if (!accent) return null
  const at = title.indexOf(accent)
  if (at < 0 || title.indexOf(accent, at + 1) >= 0) return null
  return {
    before: title.slice(0, at),
    accent,
    after: title.slice(at + accent.length),
  }
}
