/**
 * Member account transport (backend ADR-0012, `/api/account/*`).
 *
 * Same-origin session cookie plus the CSRF header the backend checks on every
 * unsafe method. The token is fetched once and re-fetched after a sign-in,
 * because Django rotates it then. Nothing here throws: a caller always gets a
 * `{ok, status, code, body}` reply and decides what to say about it.
 */

const BASE = '/api/account'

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
    // Offline or blocked: a network failure is not an account failure.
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
  state: 'pending' | 'active' | 'suspended' | 'closed'
  emailVerified: boolean
  publicProfile: boolean
  marketingOptIn: boolean
  createdAt: string
}

export interface MeOut {
  account: AccountOut
  memberships: { area: string; role: string; state: string }[]
  learning: {
    enrollments: number
    coursesCompleted: number
    lessonsDone: number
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

let cached: MeOut | null | undefined

/**
 * The signed-in member, or null when nobody is signed in. Cached for the page,
 * so several widgets asking does not mean several requests.
 */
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
    await token(true)
  }
  return reply
}

export async function logout(): Promise<Reply> {
  const reply = await call('POST', '/logout')
  cached = null
  forgetToken()
  return reply
}

export async function register(payload: {
  email: string
  password: string
  displayName: string
  locale: string
  consent: boolean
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
  if (reply.ok) cached = undefined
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

export const enroll = (courseSlug: string, locale: string) =>
  call('POST', '/learning/enroll', { courseSlug, locale })

export const unenroll = (courseSlug: string, locale: string) =>
  call('POST', '/learning/unenroll', { courseSlug, locale })

export const claimSyncCode = (code: string) =>
  call<{ rev: number }>('POST', '/learning/claim-sync', { code })

export const exportData = () => call<Record<string, unknown>>('GET', '/export')
