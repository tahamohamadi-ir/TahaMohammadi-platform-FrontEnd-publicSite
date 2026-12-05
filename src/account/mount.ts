/**
 * Behaviour for the account pages. One module, one `data-account` value per
 * page, so a page is markup plus a name rather than markup plus a script.
 *
 * Every form is server-validated; this layer only reports what the backend
 * said, in the page's own locale (`src/account/copy.ts`).
 */
import * as api from './api'
import {
  accountCopy,
  errorText,
  type AccountCopy,
  type AccountLocale,
} from './copy'

type Root = HTMLElement

const field = (root: Root, name: string): HTMLInputElement | null =>
  root.querySelector<HTMLInputElement>(`[name="${name}"]`)

const value = (root: Root, name: string): string =>
  field(root, name)?.value.trim() ?? ''

function say(
  root: Root,
  text: string,
  kind: 'ok' | 'no' = 'no',
  target = 'note',
): void {
  const node = root.querySelector<HTMLElement>(`[data-account-${target}]`)
  if (!node) return
  node.textContent = text
  node.classList.toggle('is-ok', kind === 'ok')
  node.classList.toggle('is-no', kind === 'no')
  node.hidden = !text
}

/** Disable a form while its request is in flight, so nothing double-submits. */
async function guard<T>(
  form: HTMLFormElement,
  run: () => Promise<T>,
): Promise<T> {
  const buttons = [...form.querySelectorAll<HTMLButtonElement>('button')]
  buttons.forEach((b) => (b.disabled = true))
  try {
    return await run()
  } finally {
    buttons.forEach((b) => (b.disabled = false))
  }
}

function onSubmit(
  root: Root,
  selector: string,
  handler: (form: HTMLFormElement) => Promise<void>,
): void {
  const form = root.querySelector<HTMLFormElement>(selector)
  if (!form) return
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    void guard(form, () => handler(form))
  })
}

const tokenFromUrl = (): string =>
  new URLSearchParams(location.search).get('token') ?? ''

function href(root: Root, name: string): string {
  return root.dataset[name] ?? '/'
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

async function signInPage(root: Root, copy: AccountCopy): Promise<void> {
  onSubmit(root, '[data-account-form]', async () => {
    say(root, '')
    const reply = await api.login(
      value(root, 'email'),
      field(root, 'password')?.value ?? '',
    )
    if (!reply.ok) {
      say(root, errorText(reply.code, copy))
      return
    }
    location.assign(href(root, 'next'))
  })
}

async function registerPage(
  root: Root,
  copy: AccountCopy,
  locale: AccountLocale,
): Promise<void> {
  onSubmit(root, '[data-account-form]', async (form) => {
    say(root, '')
    const reply = await api.register({
      email: value(root, 'email'),
      password: field(root, 'password')?.value ?? '',
      displayName: value(root, 'displayName'),
      locale,
      consent: field(root, 'consent')?.checked === true,
    })
    if (!reply.ok) {
      const weak = reply.fieldErrors.password ?? reply.fieldErrors.email
      say(root, weak?.length ? weak.join(' ') : errorText(reply.code, copy))
      return
    }
    form.hidden = true
    say(root, copy.registerSent, 'ok')
  })
}

async function verifyPage(root: Root, copy: AccountCopy): Promise<void> {
  const token = tokenFromUrl()
  if (token) {
    say(root, copy.verifyWorking, 'ok')
    const reply = await api.verifyEmail(token)
    say(
      root,
      reply.ok ? copy.verifyDone : copy.verifyBad,
      reply.ok ? 'ok' : 'no',
    )
    const next = root.querySelector<HTMLElement>('[data-account-next]')
    if (next && reply.ok) next.hidden = false
  } else {
    say(root, copy.verifyBad)
  }
  onSubmit(root, '[data-account-resend]', async () => {
    await api.resendVerification(value(root, 'email'))
    // The answer is the same for a known and an unknown address by design.
    say(root, copy.verifyResent, 'ok')
  })
}

async function resetPage(
  root: Root,
  copy: AccountCopy,
  locale: AccountLocale,
): Promise<void> {
  const token = tokenFromUrl()
  const ask = root.querySelector<HTMLElement>('[data-account-ask]')
  const set = root.querySelector<HTMLElement>('[data-account-set]')
  if (token) {
    if (ask) ask.hidden = true
    if (set) set.hidden = false
  }
  onSubmit(root, '[data-account-ask] form', async (form) => {
    await api.requestReset(value(root, 'email'), locale)
    form.hidden = true
    say(root, copy.resetSent, 'ok')
  })
  onSubmit(root, '[data-account-set] form', async (form) => {
    say(root, '')
    const reply = await api.confirmReset(
      token,
      field(root, 'newPassword')?.value ?? '',
    )
    if (!reply.ok) {
      const weak = reply.fieldErrors.newPassword
      say(root, weak?.length ? weak.join(' ') : errorText(reply.code, copy))
      return
    }
    form.hidden = true
    say(root, copy.resetDone, 'ok')
    const next = root.querySelector<HTMLElement>('[data-account-next]')
    if (next) next.hidden = false
  })
}

async function emailConfirmPage(root: Root, copy: AccountCopy): Promise<void> {
  const token = tokenFromUrl()
  if (!token) {
    say(root, copy.errToken)
    return
  }
  const reply = await api.confirmEmailChange(token)
  say(
    root,
    reply.ok ? copy.emailConfirmDone : errorText(reply.code, copy),
    reply.ok ? 'ok' : 'no',
  )
}

function enrollmentList(
  rows: api.EnrollmentOut[],
  copy: AccountCopy,
  locale: AccountLocale,
): string {
  if (!rows.length)
    return `<p class="lx-label">${copy.settingsNoEnrollments}</p>`
  const number = (value: number) =>
    locale === 'fa' ? value.toLocaleString('fa-IR') : String(value)
  return `<ul class="ac-courses">${rows
    .map((row) => {
      const done = row.state === 'completed'
      return `<li>
        <span class="ac-courses__title">${escapeHtml(row.courseTitle)}</span>
        <span class="lx-label" dir="ltr">${number(row.lessonsDone)}/${number(row.lessonsTotal)}</span>
        <span class="ac-bar" aria-hidden="true"><span style="inline-size:${row.percentComplete}%"></span></span>
        ${done ? `<span class="ac-badge">${copy.settingsCompleted}</span>` : ''}
      </li>`
    })
    .join('')}</ul>`
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/**
 * On the settings page the only password asked for is the current one, so
 * "email or password is wrong" would be misleading there.
 */
function settingsError(code: string, copy: AccountCopy): string {
  return code === 'CREDENTIALS_INVALID'
    ? copy.errCurrentPassword
    : errorText(code, copy)
}

async function settingsPage(
  root: Root,
  copy: AccountCopy,
  locale: AccountLocale,
): Promise<void> {
  const session = await api.me()
  const gate = root.querySelector<HTMLElement>('[data-account-gate]')
  const panel = root.querySelector<HTMLElement>('[data-account-panel]')
  if (!session) {
    if (gate) gate.hidden = false
    return
  }
  if (panel) panel.hidden = false
  const account = session.account

  const emailNode = root.querySelector<HTMLElement>('[data-account-email]')
  if (emailNode) emailNode.textContent = account.email
  const nameField = field(root, 'displayName')
  if (nameField) nameField.value = account.displayName
  const handleField = field(root, 'handle')
  if (handleField) handleField.value = account.handle ?? ''
  const bioField = root.querySelector<HTMLTextAreaElement>('[name="bio"]')
  if (bioField) bioField.value = account.bio
  const localeField = root.querySelector<HTMLSelectElement>('[name="locale"]')
  if (localeField) localeField.value = account.locale
  const publicField = field(root, 'publicProfile')
  if (publicField) publicField.checked = account.publicProfile

  const courses = root.querySelector<HTMLElement>('[data-account-courses]')
  if (courses) {
    const reply = await api.enrollments()
    courses.innerHTML = enrollmentList(
      reply.body.enrollments ?? [],
      copy,
      locale,
    )
  }

  onSubmit(root, '[data-account-profile]', async () => {
    say(root, '', 'ok', 'profile-note')
    const reply = await api.updateProfile({
      displayName: value(root, 'displayName'),
      handle: value(root, 'handle'),
      locale: localeField?.value ?? account.locale,
      bio: bioField?.value ?? '',
      publicProfile: publicField?.checked === true,
    })
    say(
      root,
      reply.ok ? copy.settingsSaved : errorText(reply.code, copy),
      reply.ok ? 'ok' : 'no',
      'profile-note',
    )
  })

  onSubmit(root, '[data-account-password]', async (form) => {
    const reply = await api.changePassword(
      field(root, 'currentPassword')?.value ?? '',
      field(root, 'newPassword')?.value ?? '',
    )
    if (reply.ok) form.reset()
    const weak = reply.fieldErrors.newPassword
    say(
      root,
      reply.ok
        ? copy.settingsPasswordChanged
        : weak?.length
          ? weak.join(' ')
          : settingsError(reply.code, copy),
      reply.ok ? 'ok' : 'no',
      'password-note',
    )
  })

  onSubmit(root, '[data-account-email-form]', async (form) => {
    const reply = await api.requestEmailChange(
      field(root, 'emailPassword')?.value ?? '',
      value(root, 'newEmail'),
    )
    if (reply.ok) form.reset()
    say(
      root,
      reply.ok ? copy.settingsEmailSent : settingsError(reply.code, copy),
      reply.ok ? 'ok' : 'no',
      'email-note',
    )
  })

  onSubmit(root, '[data-account-claim]', async (form) => {
    const reply = await api.claimSyncCode(value(root, 'code'))
    if (reply.ok) form.reset()
    say(
      root,
      reply.ok ? copy.settingsClaimDone : errorText(reply.code, copy),
      reply.ok ? 'ok' : 'no',
      'claim-note',
    )
  })

  const exportButton = root.querySelector<HTMLButtonElement>(
    '[data-account-export]',
  )
  exportButton?.addEventListener('click', async () => {
    const reply = await api.exportData()
    if (!reply.ok) {
      say(root, errorText(reply.code, copy), 'no', 'data-note')
      return
    }
    const blob = new Blob([JSON.stringify(reply.body, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'my-account.json'
    link.click()
    URL.revokeObjectURL(url)
  })

  onSubmit(root, '[data-account-close]', async () => {
    const reply = await api.closeAccount(
      field(root, 'closePassword')?.value ?? '',
    )
    if (!reply.ok) {
      say(root, settingsError(reply.code, copy), 'no', 'close-note')
      return
    }
    say(root, copy.settingsClosed, 'ok', 'close-note')
    if (panel) panel.hidden = true
  })

  const signOut = root.querySelector<HTMLButtonElement>(
    '[data-account-signout]',
  )
  signOut?.addEventListener('click', async () => {
    await api.logout()
    location.assign(href(root, 'next'))
  })
}

const PAGES: Record<
  string,
  (root: Root, copy: AccountCopy, locale: AccountLocale) => Promise<void>
> = {
  'sign-in': signInPage,
  register: registerPage,
  verify: verifyPage,
  reset: resetPage,
  email: emailConfirmPage,
  settings: settingsPage,
}

export function mountAccount(root: Root): void {
  const page = root.dataset.account ?? ''
  const locale = (root.dataset.locale === 'en' ? 'en' : 'fa') as AccountLocale
  const run = PAGES[page]
  if (run) void run(root, accountCopy(locale), locale)
}
