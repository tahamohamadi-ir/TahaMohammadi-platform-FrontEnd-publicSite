/**
 * Member account transport (backend ADR-0012 & ADR-0013, `/api/account/*`).
 *
 * Same-origin session cookie plus the CSRF header the backend checks on every
 * unsafe method. Nothing here throws: a caller always gets a `{ok, status,
 * code, body}` reply and decides what to say about it.
 */

const BASE = '/api/account'
export const ACCOUNT_HEADER_CACHE_KEY = 'tm:acct:v1'

export interface Reply<T = Record<string, unknown>> {
  ok: boolean
  status: number
  /** The backend's stable error code, '' on success. */
  code: string
  fieldErrors: Record<string, string[]>
  body: T
}

let csrf = ''

async function token(force = false): Promise<string> {
  if (csrf && !force) return csrf
  try {
    const response = await fetch(`${BASE}/csrf`, {
      cache: 'no-store',
      credentials: 'same-origin',
    })
    const body = (await response.json()) as { csrfToken?: string }
    csrf = body.csrfToken ?? ''
  } catch {
    csrf = ''
  }
  return csrf
}

/** Call after a sign-in or sign-out: the session's CSRF token changed. */
export function forgetToken(): void {
  csrf = ''
}

export function clearHeaderCache(): void {
  try {
    sessionStorage.removeItem(ACCOUNT_HEADER_CACHE_KEY)
  } catch {
    // Ignore storage unavailability
  }
}

export async function call<T = Record<string, unknown>>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  payload?: unknown,
): Promise<Reply<T>> {
  const headers: Record<string, string> = {}
  if (payload !== undefined) headers['content-type'] = 'application/json'
  if (method !== 'GET') headers['X-CSRFToken'] = await token()
  try {
    const response = await fetch(BASE + path, {
      method,
      headers,
      body: payload === undefined ? undefined : JSON.stringify(payload),
      cache: 'no-store',
      credentials: 'same-origin',
    })
    const body =
      response.status === 204 ? {} : await response.json().catch(() => ({}))
    const envelope = body as {
      code?: string
      field_errors?: Record<string, string[]>
    }
    return {
      ok: response.ok,
      status: response.status,
      code: response.ok ? '' : (envelope.code ?? 'UNKNOWN'),
      fieldErrors: envelope.field_errors ?? {},
      body: body as T,
    }
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      fieldErrors: {},
      body: {} as T,
    }
  }
}

export async function uploadMultipart<T = Record<string, unknown>>(
  path: string,
  formData: FormData,
): Promise<Reply<T>> {
  try {
    const response = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'X-CSRFToken': await token() },
      body: formData,
      cache: 'no-store',
      credentials: 'same-origin',
    })
    const body = await response.json().catch(() => ({}))
    const envelope = body as {
      code?: string
      field_errors?: Record<string, string[]>
    }
    return {
      ok: response.ok,
      status: response.status,
      code: response.ok ? '' : (envelope.code ?? 'UNKNOWN'),
      fieldErrors: envelope.field_errors ?? {},
      body: body as T,
    }
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      fieldErrors: {},
      body: {} as T,
    }
  }
}

export interface AccountOut {
  id: number
  email: string
  displayName: string
  handle: string | null
  locale: string
  timezone: string
  bio: string
  avatarId: number | null
  avatarUrl: string | null
  state: 'pending' | 'active' | 'suspended' | 'closed'
  emailVerified: boolean
  publicProfile: boolean
  marketingOptIn: boolean
  createdAt: string
}

export interface ContinueLessonOut {
  courseSlug: string
  courseTitle: string
  lessonSlug: string
  lessonTitle: string
  locale: string
  href: string
}

export interface MeOut {
  account: AccountOut
  memberships: { area: string; role: string; state: string }[]
  groups?: { id: number; slug: string; nameFa: string; nameEn: string }[]
  learning: {
    enrollments: number
    coursesCompleted: number
    lessonsDone: number
    xp?: number
    streak?: number
    continueLesson?: ContinueLessonOut | null
  }
  entitlementsCount?: number
  credits?: {
    available: number
    reserved: number
    promo: number
    monthly: number
    purchased: number
  }
  rewards?: {
    points: number
    lifetimeEarned: number
    referralCode: string
  }
}

export interface EnrollmentOut {
  courseId: number
  courseSlug: string
  courseTitle: string
  locale: string
  state: 'active' | 'completed' | 'archived'
  lessonsDone: number
  lessonsTotal: number
  percentComplete: number
  lastActivityAt: string | null
  completedAt: string | null
}

export interface CompletedLessonOut {
  lessonId: number
  lessonSlug: string
  lessonTitle: string
  doneAt: string | null
  quizCorrect: number
  quizTotal: number
}

export interface ProgressDetailCourseOut extends EnrollmentOut {
  completedLessons: CompletedLessonOut[]
}

export interface EntitlementOut {
  id: number
  scopeType: string
  scopeKey: string
  planSlug: string | null
  planTitleFa: string | null
  planTitleEn: string | null
  groupSlug: string | null
  groupNameFa: string | null
  groupNameEn: string | null
  source: string
  quotaTotal: number | null
  quotaUsed: number
  quotaRemaining: number | null
  startsAt: string | null
  expiresAt: string | null
  isActive: boolean
  reason: string
}

export interface WalletOut {
  available: number
  total: number
  reserved: number
  promo: number
  monthly: number
  purchased: number
  lifetimeEarned: number
  lifetimeSpent: number
}

export interface LedgerEntryOut {
  id: number
  entryType: string
  bucket: string
  delta: number
  balanceAfter: number
  serviceKey: string
  featureKey: string
  unitType: string
  unitsConsumed: string | null
  note: string
  createdAt: string
}

export interface PersonalPromoOut {
  id: number
  code: string
  kind: string
  titleFa: string
  titleEn: string
  discountType: string
  discountValue: number | null
  maxDiscountAmount: number | null
  usedCount: number
  maxUsesTotal: number | null
  expiresAt: string | null
  isActive: boolean
}

export interface RewardCatalogItemOut {
  slug: string
  titleFa: string
  titleEn: string
  descriptionFa: string
  descriptionEn: string
  pointsCost: number
  rewardKind: string
  stockRemaining: number | null
}

export interface RewardRedemptionOut {
  id: number
  itemSlug: string
  titleFa: string
  titleEn: string
  pointsSpent: number
  issuedCode: string | null
  grantedCredits: number
  createdAt: string
}

export interface ReferralsOut {
  code: string
  isActive: boolean
  links: { fa: string; en: string }
  config: {
    isEnabled: boolean
    referrerCredits: number
    referredCredits: number
    referrerPoints: number
    referredPoints: number
  }
  stats: {
    signedUp: number
    rewarded: number
    creditsEarned: number
    pointsEarned: number
  }
  items: {
    id: number
    referredDisplay: string
    status: string
    creditsGranted: number
    pointsGranted: number
    createdAt: string
  }[]
}

export interface PublicProfileOut {
  displayName: string
  handle: string
  bio: string
  locale: string
  avatarUrl: string | null
  joinedAt: string
  coursesCompleted: number
  lessonsDone: number
  enrollments: {
    courseSlug: string
    courseTitle: string
    locale: string
    state: string
    percentComplete: number
  }[]
  badges: { slug: string; title: string; icon: string }[]
}

let cached: MeOut | null | undefined

export async function me(force = false): Promise<MeOut | null> {
  if (cached !== undefined && !force) return cached
  const reply = await call<MeOut>('GET', '/me')
  cached = reply.ok ? reply.body : null
  return cached
}

export async function login(
  email: string,
  password: string,
): Promise<Reply<{ account: AccountOut }>> {
  const reply = await call<{ account: AccountOut }>('POST', '/login', {
    email,
    password,
  })
  if (reply.ok) {
    cached = undefined
    clearHeaderCache()
    await token(true)
  }
  return reply
}

export async function logout(): Promise<Reply> {
  const reply = await call('POST', '/logout')
  cached = null
  clearHeaderCache()
  forgetToken()
  return reply
}

export async function register(payload: {
  email: string
  password: string
  displayName: string
  locale: string
  consent: boolean
  referralCode?: string
  inviteCode?: string
}): Promise<Reply> {
  return call('POST', '/register', payload)
}

export const verifyEmail = (value: string) =>
  call('POST', '/verify-email', { token: value })

export const resendVerification = (email: string) =>
  call('POST', '/verification/resend', { email })

export const requestReset = (email: string, locale: string) =>
  call('POST', '/password/reset', { email, locale })

export const confirmReset = (value: string, newPassword: string) =>
  call('POST', '/password/reset/confirm', { token: value, newPassword })

export const confirmEmailChange = (value: string) =>
  call('POST', '/email/confirm', { token: value })

export async function updateProfile(
  patch: Record<string, unknown>,
): Promise<Reply<{ account: AccountOut }>> {
  const reply = await call<{ account: AccountOut }>('PATCH', '/me', patch)
  if (reply.ok) {
    cached = undefined
    clearHeaderCache()
  }
  return reply
}

export async function uploadAvatar(
  file: File,
): Promise<Reply<{ account: AccountOut }>> {
  const fd = new FormData()
  fd.append('file', file)
  const reply = await uploadMultipart<{ account: AccountOut }>('/avatar', fd)
  if (reply.ok) {
    cached = undefined
    clearHeaderCache()
  }
  return reply
}

export async function deleteAvatar(): Promise<Reply<{ account: AccountOut }>> {
  const reply = await call<{ account: AccountOut }>('DELETE', '/avatar')
  if (reply.ok) {
    cached = undefined
    clearHeaderCache()
  }
  return reply
}

export const changePassword = (currentPassword: string, newPassword: string) =>
  call('POST', '/password', { currentPassword, newPassword })

export const requestEmailChange = (password: string, email: string) =>
  call('POST', '/email', { password, email })

export const closeAccount = (password: string) =>
  call('POST', '/close', { password, confirm: true })

export const enrollments = () =>
  call<{ enrollments: EnrollmentOut[] }>('GET', '/learning/enrollments')

export const progressDetail = () =>
  call<{
    courses: ProgressDetailCourseOut[]
    continueLesson: ContinueLessonOut | null
  }>('GET', '/learning/progress-detail')

export const claimSyncCode = (code: string) =>
  call<{ rev: number }>('POST', '/learning/claim-sync', { code })

export const exportData = () => call<Record<string, unknown>>('GET', '/export')

export const myEntitlements = () =>
  call<{
    groups: { id: number; slug: string; nameFa: string; nameEn: string }[]
    entitlements: EntitlementOut[]
  }>('GET', '/entitlements')

export const myWallet = () =>
  call<{
    wallet: WalletOut
    valuations: Record<string, { currency: string; amountPerCredit: string }>
  }>('GET', '/wallet')

export const myWalletLedger = (page = 1) =>
  call<{
    items: LedgerEntryOut[]
    page: number
    pageSize: number
    total: number
  }>('GET', `/wallet/ledger?page=${page}&pageSize=20`)

export const redeemPromo = (code: string) =>
  call<{
    redemption: {
      code: string
      kind: string
      grantedCredits: number
      grantedEntitlementId: number | null
    }
  }>('POST', '/promos/redeem', { code })

export const myPersonalPromos = () =>
  call<{ items: PersonalPromoOut[] }>('GET', '/promos/mine')

export const myReferrals = () => call<ReferralsOut>('GET', '/referrals')

export const myRewards = () =>
  call<{
    wallet: { balance: number; lifetimeEarned: number; lifetimeSpent: number }
    catalog: RewardCatalogItemOut[]
    ledger: {
      id: number
      eventType: string
      delta: number
      balanceAfter: number
      note: string
      createdAt: string
    }[]
    redemptions: RewardRedemptionOut[]
  }>('GET', '/rewards')

export const redeemReward = (slug: string) =>
  call<{
    redemption: {
      id: number
      issuedCode: string | null
      grantedCredits: number
      grantedEntitlementId: number | null
    }
    wallet: { balance: number; lifetimeEarned: number; lifetimeSpent: number }
  }>('POST', `/rewards/${encodeURIComponent(slug)}/redeem`, {})

export async function fetchPublicProfile(
  handle: string,
): Promise<Reply<{ profile: PublicProfileOut }>> {
  try {
    const response = await fetch(`/api/members/${encodeURIComponent(handle)}`, {
      cache: 'no-store',
    })
    const body = await response.json().catch(() => ({}))
    const env = body as { code?: string }
    return {
      ok: response.ok,
      status: response.status,
      code: response.ok ? '' : (env.code ?? 'NOT_FOUND'),
      fieldErrors: {},
      body: body as { profile: PublicProfileOut },
    }
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      fieldErrors: {},
      body: {} as { profile: PublicProfileOut },
    }
  }
}
