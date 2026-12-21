/**
 * Client-side hydration for ADR-0014 locked detail pages and authorized hidden items.
 * Zero extra requests for anonymous visitors: only calls authenticated APIs when a
 * member header session cache exists in sessionStorage.
 */
import { ACCOUNT_HEADER_CACHE_KEY } from '../account/api'
import {
  accessApiEndpoint,
  lockCopy,
  privateItemViewerHref,
  type ContentAccessMeta,
} from '../lib/access'

function hasSignedInHint(): boolean {
  try {
    return Boolean(sessionStorage.getItem(ACCOUNT_HEADER_CACHE_KEY))
  } catch {
    return false
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderStoryBlocks(story: unknown): string {
  if (!story || typeof story !== 'object') return ''
  const sections = (story as { sections?: unknown[] }).sections
  if (!Array.isArray(sections)) return ''
  const parts: string[] = []
  for (const sec of sections) {
    if (!sec || typeof sec !== 'object') continue
    const blocks = (sec as { blocks?: unknown[] }).blocks
    if (!Array.isArray(blocks)) continue
    for (const blk of blocks) {
      if (!blk || typeof blk !== 'object') continue
      const settings = (blk as { settings?: Record<string, unknown> }).settings
      if (!settings) continue
      const text =
        (typeof settings.text === 'string' && settings.text) ||
        (typeof settings.body === 'string' && settings.body) ||
        (typeof settings.content === 'string' && settings.content) ||
        ''
      if (text.trim()) {
        parts.push(`<p>${escapeHtml(text)}</p>`)
      }
    }
  }
  return parts.join('')
}

function renderUnlockedMarkup(
  type: string,
  data: Record<string, unknown>,
  locale: 'fa' | 'en',
): string {
  const copy = lockCopy(locale)
  const parts: string[] = [
    `<p class="access-unlocked-badge" style="display:inline-block;padding:0.25rem 0.7rem;border-radius:999px;font-size:0.8rem;font-weight:600;color:var(--accent,#097b69);background:color-mix(in srgb,var(--accent,#097b69) 12%,transparent);margin-bottom:1rem;">${escapeHtml(copy.unlockedLabel)}</p>`,
  ]

  if (typeof data.body === 'string' && data.body.trim()) {
    // Back-End sanitizes rich-text body before returning.
    parts.push(`<div class="access-unlocked-body">${data.body}</div>`)
  } else if (
    typeof data.methods_summary === 'string' &&
    data.methods_summary.trim()
  ) {
    parts.push(`<p>${escapeHtml(data.methods_summary)}</p>`)
  } else if (typeof data.description === 'string' && data.description.trim()) {
    parts.push(`<p>${escapeHtml(data.description)}</p>`)
  }

  const storyHtml = renderStoryBlocks(data.story)
  if (storyHtml) {
    parts.push(`<div class="access-unlocked-story">${storyHtml}</div>`)
  }

  const links: string[] = []
  if (type === 'project') {
    for (const [key, label] of [
      ['demo_url', locale === 'en' ? 'Demo' : 'نمایش'],
      ['code_url', locale === 'en' ? 'Code' : 'کد'],
      ['data_url', locale === 'en' ? 'Data' : 'داده'],
    ] as const) {
      const href = data[key]
      if (typeof href === 'string' && /^https?:\/\//i.test(href)) {
        links.push(
          `<a href="${escapeHtml(href)}" rel="noopener noreferrer" target="_blank">${escapeHtml(label)}</a>`,
        )
      }
    }
  } else if (type === 'book') {
    const href = data.url
    if (typeof href === 'string' && /^https?:\/\//i.test(href)) {
      links.push(
        `<a href="${escapeHtml(href)}" rel="noopener noreferrer" target="_blank">${locale === 'en' ? 'Open book resource' : 'مشاهده منبع کتاب'}</a>`,
      )
    }
  }

  if (links.length) {
    parts.push(
      `<div style="display:flex;flex-wrap:wrap;gap:0.75rem;margin-top:1rem;">${links.join('')}</div>`,
    )
  }

  return parts.join('')
}

async function hydrateLockedCards(): Promise<void> {
  if (!hasSignedInHint()) return
  const cards = document.querySelectorAll<HTMLElement>(
    '[data-access-lock-card]',
  )
  for (const card of cards) {
    if (card.dataset.accessHydrated === '1') continue
    card.dataset.accessHydrated = '1'
    const type = card.dataset.accessType ?? ''
    const key = card.dataset.accessKey ?? ''
    const locale = card.dataset.accessLocale === 'en' ? 'en' : 'fa'
    const url = accessApiEndpoint(locale, type, key)
    if (!url) continue
    try {
      const res = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) continue
      const data = (await res.json()) as Record<string, unknown> & {
        access?: ContentAccessMeta | null
      }
      if (data.access?.locked) continue
      const slot = card.nextElementSibling as HTMLElement | null
      if (slot && slot.hasAttribute('data-access-unlocked-slot')) {
        slot.innerHTML = renderUnlockedMarkup(type, data, locale)
        slot.hidden = false
      }
      card.hidden = true
    } catch {
      // Keep static lock card on network failure.
    }
  }
}

async function hydratePrivateCatalog(): Promise<void> {
  if (!hasSignedInHint()) return
  const containers = document.querySelectorAll<HTMLElement>(
    '[data-private-catalog-slot]',
  )
  const badges = document.querySelectorAll<HTMLElement>(
    '[data-access-card-badge]',
  )
  if (!containers.length && !badges.length) return

  const locale =
    containers[0]?.dataset.locale === 'en' ||
    document.documentElement.lang === 'en'
      ? 'en'
      : 'fa'
  const requestedTypes = Array.from(
    new Set(
      Array.from(containers).flatMap((c) =>
        (c.dataset.types ?? 'project,book,article,course,lesson')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ),
  )
  const typesParam =
    requestedTypes.length > 0
      ? requestedTypes.join(',')
      : 'project,book,article,course,lesson'

  try {
    const res = await fetch(
      `/api/account/private-catalog?locale=${locale}&types=${encodeURIComponent(typesParam)}`,
      {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      },
    )
    if (!res.ok) return
    const payload = (await res.json()) as {
      unlockedHidden?: {
        type: string
        slug: string
        courseSlug?: string
        title: string
        summary: string
      }[]
      unlockedLocked?: { targetType: string; targetKey: string }[]
    }

    const unlockedSet = new Set(
      (payload.unlockedLocked ?? []).map(
        (u) => `${u.targetType}:${u.targetKey}`,
      ),
    )
    for (const badge of badges) {
      const key = badge.dataset.accessCardKey ?? ''
      if (unlockedSet.has(key)) {
        badge.dataset.unlocked = '1'
        const textEl = badge.querySelector<HTMLElement>(
          '[data-access-card-text]',
        )
        if (textEl && badge.dataset.unlockedLabel) {
          textEl.textContent = badge.dataset.unlockedLabel
        }
      }
    }

    const items = payload.unlockedHidden ?? []
    if (!items.length) return
    const copy = lockCopy(locale)
    for (const container of containers) {
      if (container.dataset.catalogHydrated === '1') continue
      container.dataset.catalogHydrated = '1'
      const slotTypes = new Set(
        (container.dataset.types ?? 'project,book,article,course,lesson')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
      const matching = items.filter((it) => slotTypes.has(it.type))
      if (!matching.length) continue
      const listHtml = matching
        .map((it) => {
          const targetKey =
            it.type === 'lesson' && it.courseSlug
              ? `${it.courseSlug}/${it.slug}`
              : it.slug
          const href = privateItemViewerHref(locale, it.type, targetKey)
          return `<a class="private-catalog-card" href="${escapeHtml(href)}"><span class="private-catalog-badge">${escapeHtml(copy.privateBadge)}</span><strong>${escapeHtml(it.title)}</strong>${it.summary ? `<span>${escapeHtml(it.summary)}</span>` : ''}</a>`
        })
        .join('')
      container.innerHTML = `<h2 class="private-catalog-heading">${escapeHtml(copy.privateSectionTitle)}</h2><div class="private-catalog-grid">${listHtml}</div>`
      container.hidden = false
    }
  } catch {
    // Ignore network errors cleanly.
  }
}

void hydrateLockedCards()
void hydratePrivateCatalog()
