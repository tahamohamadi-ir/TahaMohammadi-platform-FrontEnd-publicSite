/**
 * CV/resume page family — supports BOTH data-driven structured resumes from
 * `GET /api/v1/cv/{locale}` (editable in admin, exported on demand as A4 PDF,
 * Markdown, or JSON) AND legacy static downloads from `GET /api/site`.
 */

import type { PublicDownloadOut } from './site-settings-content'
import {
  fetchPublicSiteSettings,
  hasPublishedDownloads,
} from './site-settings-content'
import { canFetchPublicApi } from './api/resolve-url'
import { publicFetch } from './api/public-fetch'
import { shellCopy, type Locale } from './navigation'

export interface PublicResumeLink {
  label?: string
  url?: string
}

export interface PublicResumeData {
  header?: {
    fullName?: string
    headline?: string
    location?: string
    email?: string
    updatedAt?: string
    links?: PublicResumeLink[]
  }
  summary?: string
  researchInterests?: string[]
  education?: Array<{
    degree?: string
    institution?: string
    period?: string
    gpa?: string
    details?: string
  }>
  experience?: Array<{
    role?: string
    organization?: string
    period?: string
    highlights?: string[]
  }>
  projects?: Array<{
    title?: string
    period?: string
    summary?: string
    caveat?: string
    url?: string
  }>
  publications?: Array<{ title?: string; status?: string } | string>
  skills?: Array<{ category?: string; items?: string }>
  certificates?: Array<{ title?: string; issuer?: string; hours?: string }>
  languages?: Array<{ name?: string; level?: string } | string>
}

export interface PublicResumeDocument {
  variant: 'academic' | 'industry' | string
  locale: string
  title: string
  updatedAt: string
  data: PublicResumeData
}

export type CvPageModel =
  | { status: 'unavailable' }
  | {
      status: 'ready'
      downloads: PublicDownloadOut[]
      resumes?: PublicResumeDocument[]
    }

/** Approved seed.empty.cv.* unavailable copy — not a fabricated download. */
export function getCvUnavailableCopy(locale: Locale): {
  title: string
  message: string
} {
  return locale === 'en'
    ? {
        title: getCvRouteTitle('en'),
        message:
          'The current public CV is not yet available for download. A reviewed, owner-approved version will be linked here when ready.',
      }
    : {
        title: getCvRouteTitle('fa'),
        message:
          'نسخه عمومی رزومه هنوز منتشر نشده است. پس از بازبینی و تأیید مالک سایت، نسخه جاری از همین بخش در دسترس و قابل دانلود خواهد بود.',
      }
}

export function getCvRouteTitle(locale: Locale): string {
  return shellCopy.cv[locale]
}

export function formatDownloadMeta(download: PublicDownloadOut): string {
  const parts: string[] = []
  if (download.kind) parts.push(download.kind)
  if (download.updated_at) parts.push(download.updated_at)
  if (download.size_bytes > 0) {
    const kb = Math.round(download.size_bytes / 1024)
    parts.push(`${kb} KB`)
  }
  return parts.join(' · ')
}

export function resumeExportHref(
  locale: Locale,
  variant: string,
  format: 'html' | 'md' | 'json',
  autoPrint = false,
): string {
  const base = `/api/v1/cv/${locale}/${encodeURIComponent(variant)}/export?format=${format}`
  return autoPrint ? `${base}&print=1` : base
}

export async function fetchPublicResumes(
  locale: Locale,
): Promise<PublicResumeDocument[]> {
  if (!canFetchPublicApi()) return []
  try {
    const res = await publicFetch(`/api/v1/cv/${locale}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return []
    const items = (await res.json()) as PublicResumeDocument[]
    return Array.isArray(items)
      ? items.filter((item) => item && item.variant && item.data)
      : []
  } catch {
    return []
  }
}

export async function fetchCvPageModel(locale: Locale): Promise<CvPageModel> {
  const [settings, resumes] = await Promise.all([
    fetchPublicSiteSettings(),
    fetchPublicResumes(locale),
  ])
  const downloads = settings?.downloads ?? []

  if (resumes.length === 0 && !hasPublishedDownloads(downloads)) {
    return { status: 'unavailable' }
  }

  return { status: 'ready', downloads, resumes }
}

/** Takes the model of the other locale, not of the page being rendered. */
export function resolveCvAlternateAvailability(
  alternateModel: CvPageModel,
): boolean {
  return alternateModel.status === 'ready'
}
