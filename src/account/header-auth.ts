/**
 * Progressive header account control with 60s sessionStorage cache to prevent CLS.
 */
import { ACCOUNT_HEADER_CACHE_KEY, clearHeaderCache, logout, me } from './api'
import { accountCopy, type AccountLocale } from './copy'

interface HeaderCache {
  displayName: string
  email: string
  avatarUrl: string | null
  credits: number
  points: number
  fetchedAt: number
}

const CACHE_TTL_MS = 60_000

function readCache(): HeaderCache | null {
  try {
    const raw = sessionStorage.getItem(ACCOUNT_HEADER_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as HeaderCache
    if (Date.now() - (parsed.fetchedAt || 0) > CACHE_TTL_MS) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(data: HeaderCache): void {
  try {
    sessionStorage.setItem(ACCOUNT_HEADER_CACHE_KEY, JSON.stringify(data))
  } catch {
    // Ignore
  }
}

function initials(name: string, email: string): string {
  const src = (name || email || '?').trim()
  return src.slice(0, 1).toUpperCase()
}

function renderSignedIn(
  root: HTMLElement,
  data: HeaderCache,
  locale: AccountLocale,
): void {
  const copy = accountCopy(locale)
  const guest = root.querySelector<HTMLElement>('[data-header-account-guest]')
  const trigger = root.querySelector<HTMLButtonElement>(
    '[data-header-account-trigger]',
  )
  const avatar = root.querySelector<HTMLElement>('[data-header-account-avatar]')
  const label = root.querySelector<HTMLElement>('[data-header-account-label]')
  const menuName = root.querySelector<HTMLElement>('[data-header-menu-name]')
  const menuEmail = root.querySelector<HTMLElement>('[data-header-menu-email]')
  const menuCredits = root.querySelector<HTMLElement>(
    '[data-header-menu-credits]',
  )
  const menuPoints = root.querySelector<HTMLElement>(
    '[data-header-menu-points]',
  )

  if (guest) guest.hidden = true
  if (trigger) trigger.hidden = false
  const name = data.displayName || data.email.split('@')[0] || ''
  if (label) label.textContent = name
  if (menuName) menuName.textContent = name
  if (menuEmail) menuEmail.textContent = data.email
  const fmt = (n: number) =>
    locale === 'fa' ? n.toLocaleString('fa-IR') : String(n)
  if (menuCredits)
    menuCredits.textContent = `${copy.kpiCredits}: ${fmt(data.credits)}`
  if (menuPoints)
    menuPoints.textContent = `${copy.kpiPoints}: ${fmt(data.points)}`
  if (avatar) {
    avatar.textContent = ''
    if (data.avatarUrl) {
      const img = document.createElement('img')
      img.src = data.avatarUrl
      img.alt = ''
      avatar.appendChild(img)
    } else {
      avatar.textContent = initials(data.displayName, data.email)
    }
  }
}

function renderGuest(root: HTMLElement): void {
  const guest = root.querySelector<HTMLElement>('[data-header-account-guest]')
  const trigger = root.querySelector<HTMLButtonElement>(
    '[data-header-account-trigger]',
  )
  const menu = root.querySelector<HTMLElement>('[data-header-account-menu]')
  if (guest) guest.hidden = false
  if (trigger) {
    trigger.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
  }
  if (menu) menu.hidden = true
}

export function enhanceHeaderAccount(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-header-account]')
  for (const root of roots) {
    if (root.dataset.enhanced === '1') continue
    root.dataset.enhanced = '1'
    const locale = (root.dataset.locale === 'en' ? 'en' : 'fa') as AccountLocale

    const cached = readCache()
    if (cached) renderSignedIn(root, cached, locale)

    const trigger = root.querySelector<HTMLButtonElement>(
      '[data-header-account-trigger]',
    )
    const menu = root.querySelector<HTMLElement>('[data-header-account-menu]')
    const signOutBtn = root.querySelector<HTMLButtonElement>(
      '[data-header-account-signout]',
    )

    const closeMenu = () => {
      if (menu) menu.hidden = true
      if (trigger) trigger.setAttribute('aria-expanded', 'false')
    }

    trigger?.addEventListener('click', (event) => {
      event.stopPropagation()
      if (!menu) return
      const nextOpen = menu.hidden
      menu.hidden = !nextOpen
      trigger.setAttribute('aria-expanded', String(nextOpen))
    })

    document.addEventListener('click', (event) => {
      if (!root.contains(event.target as Node)) closeMenu()
    })

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenu()
    })

    signOutBtn?.addEventListener('click', async () => {
      await logout()
      renderGuest(root)
      const target = root.dataset.loginHref ?? '/'
      location.assign(target)
    })

    void me().then((session) => {
      if (!session || session.account.state !== 'active') {
        clearHeaderCache()
        renderGuest(root)
        return
      }
      const next: HeaderCache = {
        displayName: session.account.displayName,
        email: session.account.email,
        avatarUrl: session.account.avatarUrl,
        credits: session.credits?.available ?? 0,
        points: session.rewards?.points ?? 0,
        fetchedAt: Date.now(),
      }
      writeCache(next)
      renderSignedIn(root, next, locale)
    })
  }
}
