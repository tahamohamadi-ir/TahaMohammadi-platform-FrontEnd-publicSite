/**
 * Behaviour for all account pages & the 6-tab Member Hub (ADR-0012 & ADR-0013).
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

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function fmtNum(value: number, locale: AccountLocale): string {
  return locale === 'fa' ? value.toLocaleString('fa-IR') : String(value)
}

function fmtDate(
  iso: string | null | undefined,
  locale: AccountLocale,
): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(locale === 'fa' ? 'fa-IR' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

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

function sayEl(
  node: HTMLElement | null,
  text: string,
  kind: 'ok' | 'no' = 'no',
): void {
  if (!node) return
  node.textContent = text
  node.classList.toggle('is-ok', kind === 'ok')
  node.classList.toggle('is-no', kind === 'no')
  node.hidden = !text
}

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

function copyText(
  text: string,
  button: HTMLButtonElement,
  copy: AccountCopy,
): void {
  const orig = button.textContent ?? ''
  void navigator.clipboard?.writeText(text).then(() => {
    button.textContent = copy.copied
    setTimeout(() => {
      button.textContent = orig
    }, 1500)
  })
}

function renderAvatarEl(
  el: HTMLElement | null,
  account: { displayName: string; email?: string; avatarUrl: string | null },
): void {
  if (!el) return
  el.textContent = ''
  if (account.avatarUrl) {
    const img = document.createElement('img')
    img.src = account.avatarUrl
    img.alt = account.displayName || ''
    el.appendChild(img)
  } else {
    const src = (account.displayName || account.email || '?').trim()
    el.textContent = src.slice(0, 1).toUpperCase()
  }
}

// ---------------------------------------------------------------------------
// Auth Pages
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
  const params = new URLSearchParams(location.search)
  const refParam = (params.get('ref') ?? '').trim().toUpperCase()
  const inviteParam = (params.get('invite') ?? '').trim().toUpperCase()
  const codeInput = field(root, 'promoOrRefCode')
  const badge = root.querySelector<HTMLElement>('[data-account-code-badge]')
  let modeFromUrl: 'ref' | 'invite' | '' = ''
  if (inviteParam) {
    modeFromUrl = 'invite'
    if (codeInput) codeInput.value = inviteParam
    if (badge) {
      badge.textContent = `${copy.registerCodeApplied} ${inviteParam}`
      badge.hidden = false
    }
  } else if (refParam) {
    modeFromUrl = 'ref'
    if (codeInput) codeInput.value = refParam
    if (badge) {
      badge.textContent = `${copy.registerCodeApplied} ${refParam}`
      badge.hidden = false
    }
  }

  onSubmit(root, '[data-account-form]', async (form) => {
    say(root, '')
    const rawCode = value(root, 'promoOrRefCode').toUpperCase()
    const isRef =
      modeFromUrl === 'ref' || (modeFromUrl === '' && rawCode.startsWith('TM-'))
    const reply = await api.register({
      email: value(root, 'email'),
      password: field(root, 'password')?.value ?? '',
      displayName: value(root, 'displayName'),
      locale,
      consent: field(root, 'consent')?.checked === true,
      referralCode: rawCode && isRef ? rawCode : '',
      inviteCode: rawCode && !isRef ? rawCode : '',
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

// ---------------------------------------------------------------------------
// Member Hub (6-Tab Dashboard)
// ---------------------------------------------------------------------------

function courseCardsHtml(
  courses: api.ProgressDetailCourseOut[],
  copy: AccountCopy,
  locale: AccountLocale,
): string {
  if (!courses.length) {
    return `<p class="ac__intro">${escapeHtml(copy.settingsNoEnrollments)}</p>`
  }
  return `<div class="ac-course-grid">${courses
    .map((c) => {
      const done = c.state === 'completed'
      const courseHref = `/${c.locale || locale}/education/${encodeURIComponent(c.courseSlug)}/`
      const lessonsHtml = c.completedLessons.length
        ? `<details class="ac-details">
            <summary>${escapeHtml(copy.completedLessonsToggle)} (${fmtNum(c.completedLessons.length, locale)})</summary>
            <ul class="ac-lesson-list">${c.completedLessons
              .map((l) => {
                const quiz =
                  l.quizTotal > 0
                    ? `<span dir="ltr">${escapeHtml(copy.quizScore)} ${fmtNum(l.quizCorrect, locale)}/${fmtNum(l.quizTotal, locale)}</span>`
                    : ''
                return `<li><span>${escapeHtml(l.lessonTitle)}</span>${quiz}</li>`
              })
              .join('')}</ul>
          </details>`
        : ''
      return `<article class="ac-course-card">
        <div class="ac-course-card__head">
          <a href="${courseHref}" class="ac-course-card__title">${escapeHtml(c.courseTitle)}</a>
          <span class="ac-badge ${done ? '' : 'ac-badge--muted'}">${escapeHtml(
            done ? copy.settingsCompleted : copy.settingsInProgress,
          )}</span>
        </div>
        <div class="ac-bar" aria-hidden="true"><span style="inline-size:${c.percentComplete}%"></span></div>
        <div style="display:flex;justify-content:space-between;font-size:var(--text-xs);color:var(--muted)">
          <span dir="ltr">${fmtNum(c.lessonsDone, locale)}/${fmtNum(c.lessonsTotal, locale)} · ${fmtNum(c.percentComplete, locale)}%</span>
          <span>${fmtDate(c.lastActivityAt, locale)}</span>
        </div>
        ${lessonsHtml}
      </article>`
    })
    .join('')}</div>`
}

function setupTabs(root: Root): (tabName: string) => void {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-tab]')]
  const panels = [...root.querySelectorAll<HTMLElement>('[data-tabpanel]')]

  const activate = (name: string, pushHash = false) => {
    const valid = tabs.some((t) => t.dataset.tab === name) ? name : 'progress'
    for (const tab of tabs) {
      const active = tab.dataset.tab === valid
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.tabpanel !== valid
    }
    if (pushHash && location.hash !== `#${valid}`) {
      history.replaceState(null, '', `#${valid}`)
    }
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      activate(tab.dataset.tab ?? 'progress', true)
    })
    tab.addEventListener('keydown', (e) => {
      const idx = tabs.indexOf(tab)
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const isRtl = getComputedStyle(root).direction === 'rtl'
        const step = (e.key === 'ArrowRight') !== isRtl ? 1 : -1
        const next = tabs[(idx + step + tabs.length) % tabs.length]
        next?.focus()
        activate(next?.dataset.tab ?? 'progress', true)
      }
    })
  }

  const fromHash = () => {
    const raw = location.hash.replace(/^#/, '')
    if (raw) activate(raw)
  }
  addEventListener('hashchange', fromHash)
  fromHash()
  return (name) => activate(name, true)
}

async function settingsPage(
  root: Root,
  copy: AccountCopy,
  locale: AccountLocale,
): Promise<void> {
  const session = await api.me(true)
  const gate = root.querySelector<HTMLElement>('[data-account-gate]')
  const panel = root.querySelector<HTMLElement>('[data-account-panel]')
  if (!session) {
    if (gate) gate.hidden = false
    return
  }
  if (panel) panel.hidden = false
  setupTabs(root)

  const refreshHero = (s: api.MeOut) => {
    const a = s.account
    renderAvatarEl(root.querySelector('[data-hub-avatar]'), a)
    renderAvatarEl(root.querySelector('[data-profile-avatar]'), a)
    const delBtn = root.querySelector<HTMLButtonElement>('[data-avatar-delete]')
    if (delBtn) delBtn.hidden = !a.avatarUrl

    const nameEl = root.querySelector<HTMLElement>('[data-hub-name]')
    if (nameEl) nameEl.textContent = a.displayName || a.email.split('@')[0]
    const emailEl = root.querySelector<HTMLElement>('[data-account-email]')
    if (emailEl) emailEl.textContent = a.email

    const roleEl = root.querySelector<HTMLElement>('[data-hub-role]')
    if (roleEl && s.memberships.length) {
      roleEl.textContent = s.memberships.map((m) => m.role).join(' · ')
      roleEl.hidden = false
    }

    const handleLink = root.querySelector<HTMLAnchorElement>(
      '[data-hub-handle-link]',
    )
    const pubWrap = root.querySelector<HTMLElement>('[data-public-link-wrap]')
    const pubAnchor = root.querySelector<HTMLAnchorElement>(
      '[data-public-link-anchor]',
    )
    if (a.handle) {
      const pubUrl = `/${locale}/member/?u=${encodeURIComponent(a.handle)}`
      if (handleLink) {
        handleLink.textContent = `@${a.handle}`
        handleLink.href = pubUrl
        handleLink.hidden = !a.publicProfile
      }
      if (pubWrap && pubAnchor) {
        pubAnchor.href = pubUrl
        pubAnchor.textContent = `${location.origin}${pubUrl}`
        pubWrap.hidden = !a.publicProfile
      }
    } else {
      if (handleLink) handleLink.hidden = true
      if (pubWrap) pubWrap.hidden = true
    }

    const contBtn = root.querySelector<HTMLAnchorElement>('[data-hub-continue]')
    if (contBtn) {
      const cl = s.learning.continueLesson
      if (cl) {
        contBtn.href = cl.href
        contBtn.textContent = `${copy.continueLearning}: ${cl.lessonTitle}`
      } else {
        contBtn.href = contBtn.dataset.fallbackHref ?? '/'
        contBtn.textContent =
          contBtn.dataset.fallbackLabel ?? copy.startFirstCourse
      }
    }

    const kpiLessons = root.querySelector<HTMLElement>('[data-kpi-lessons]')
    if (kpiLessons)
      kpiLessons.textContent = fmtNum(s.learning.lessonsDone ?? 0, locale)
    const kpiStreak = root.querySelector<HTMLElement>('[data-kpi-streak]')
    if (kpiStreak) {
      kpiStreak.textContent = `${fmtNum(s.learning.streak ?? 0, locale)} ${copy.daysStreak} · ${fmtNum(s.learning.xp ?? 0, locale)} XP`
    }
    const kpiPoints = root.querySelector<HTMLElement>('[data-kpi-points]')
    if (kpiPoints)
      kpiPoints.textContent = fmtNum(s.rewards?.points ?? 0, locale)
    const kpiCredits = root.querySelector<HTMLElement>('[data-kpi-credits]')
    if (kpiCredits)
      kpiCredits.textContent = fmtNum(s.credits?.available ?? 0, locale)
  }

  refreshHero(session)

  // Populate profile form
  const account = session.account
  const nameField = field(root, 'displayName')
  if (nameField) nameField.value = account.displayName
  const handleField = field(root, 'handle')
  if (handleField) handleField.value = account.handle ?? ''
  const tzField = field(root, 'timezone')
  if (tzField) tzField.value = account.timezone || 'Asia/Tehran'
  const bioField = root.querySelector<HTMLTextAreaElement>('[name="bio"]')
  const bioCount = root.querySelector<HTMLElement>('[data-bio-count]')
  const syncBioCount = () => {
    if (bioCount && bioField) {
      bioCount.textContent = `${bioField.value.length} / 600`
    }
  }
  if (bioField) {
    bioField.value = account.bio
    syncBioCount()
    bioField.addEventListener('input', syncBioCount)
  }
  const localeField = root.querySelector<HTMLSelectElement>('[name="locale"]')
  if (localeField) localeField.value = account.locale
  const publicField = field(root, 'publicProfile')
  if (publicField) publicField.checked = account.publicProfile

  root
    .querySelector<HTMLButtonElement>('[data-copy-public-link]')
    ?.addEventListener('click', (e) => {
      const pubAnchor = root.querySelector<HTMLAnchorElement>(
        '[data-public-link-anchor]',
      )
      if (pubAnchor?.textContent) {
        copyText(
          pubAnchor.textContent,
          e.currentTarget as HTMLButtonElement,
          copy,
        )
      }
    })

  // Load progress detail
  const loadCourses = async () => {
    const coursesEl = root.querySelector<HTMLElement>('[data-account-courses]')
    if (!coursesEl) return
    const reply = await api.progressDetail()
    coursesEl.innerHTML = courseCardsHtml(
      reply.body.courses ?? [],
      copy,
      locale,
    )
  }

  // Load entitlements & groups
  const loadAccess = async () => {
    const entEl = root.querySelector<HTMLElement>('[data-account-entitlements]')
    const grpSection = root.querySelector<HTMLElement>('[data-groups-section]')
    const grpEl = root.querySelector<HTMLElement>('[data-account-groups]')
    const reply = await api.myEntitlements()
    if (!reply.ok) return
    const groups = reply.body.groups ?? []
    if (grpSection && grpEl) {
      grpSection.hidden = groups.length === 0
      grpEl.innerHTML = groups
        .map(
          (g) =>
            `<li class="ac-badge">${escapeHtml(locale === 'fa' ? g.nameFa : g.nameEn || g.nameFa)}</li>`,
        )
        .join('')
    }
    if (entEl) {
      const ents = reply.body.entitlements ?? []
      if (!ents.length) {
        entEl.innerHTML = `<p class="ac__intro">${escapeHtml(copy.noEntitlements)}</p>`
      } else {
        entEl.innerHTML = `<div class="ac-table-wrap"><table class="ac-table"><tbody>${ents
          .map((e) => {
            const label =
              (locale === 'fa' ? e.planTitleFa : e.planTitleEn) ||
              `${e.scopeType}:${e.scopeKey}`
            const quota =
              e.quotaTotal !== null
                ? `<span class="ac-badge ac-badge--flag" dir="ltr">${fmtNum(e.quotaRemaining ?? 0, locale)}/${fmtNum(e.quotaTotal, locale)} ${escapeHtml(copy.quotaRemaining)}</span>`
                : ''
            const exp = e.expiresAt
              ? `${escapeHtml(copy.expiresAt)} ${fmtDate(e.expiresAt, locale)}`
              : escapeHtml(copy.permanent)
            return `<tr>
              <td><strong>${escapeHtml(label)}</strong> ${quota}</td>
              <td><span class="ac-badge ${e.isActive ? '' : 'ac-badge--muted'}">${escapeHtml(e.source)}</span></td>
              <td>${exp}</td>
            </tr>`
          })
          .join('')}</tbody></table></div>`
      }
    }
  }

  // Load wallet & ledger
  const loadCredits = async () => {
    const [wReply, lReply] = await Promise.all([
      api.myWallet(),
      api.myWalletLedger(1),
    ])
    if (wReply.ok) {
      const w = wReply.body.wallet
      const set = (sel: string, val: number) => {
        const node = root.querySelector<HTMLElement>(sel)
        if (node) node.textContent = fmtNum(val, locale)
      }
      set('[data-wallet-available]', w.available)
      set('[data-wallet-reserved]', w.reserved)
      set('[data-wallet-promo]', w.promo)
      set('[data-wallet-monthly]', w.monthly)
      set('[data-wallet-purchased]', w.purchased)

      const valNode = root.querySelector<HTMLElement>('[data-wallet-valuation]')
      const irt = wReply.body.valuations?.IRT
      const usd = wReply.body.valuations?.USD
      if (valNode && (irt || usd)) {
        const parts: string[] = []
        if (irt) {
          const totalIrt = Math.round(w.available * Number(irt.amountPerCredit))
          parts.push(
            `${totalIrt.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')} IRT`,
          )
        }
        if (usd) {
          const totalUsd = (w.available * Number(usd.amountPerCredit)).toFixed(
            2,
          )
          parts.push(`$${totalUsd} USD`)
        }
        valNode.textContent = `${copy.approxValue} ${parts.join(' · ')}`
        valNode.hidden = false
      }
    }
    const ledgerEl = root.querySelector<HTMLElement>('[data-wallet-ledger]')
    if (ledgerEl && lReply.ok) {
      const items = lReply.body.items ?? []
      if (!items.length) {
        ledgerEl.innerHTML = `<p class="ac__intro">${escapeHtml(copy.noLedger)}</p>`
      } else {
        ledgerEl.innerHTML = `<div class="ac-table-wrap"><table class="ac-table"><tbody>${items
          .map((item) => {
            const sign = item.delta >= 0 ? '+' : ''
            const cls = item.delta >= 0 ? 'is-ok' : 'is-no'
            const units = item.unitsConsumed
              ? ` · <span dir="ltr">${escapeHtml(item.unitsConsumed)} ${escapeHtml(item.unitType)}</span>`
              : ''
            return `<tr>
              <td>${fmtDate(item.createdAt, locale)}</td>
              <td>${escapeHtml(item.note || item.featureKey || item.entryType)}${units}</td>
              <td><span class="ac-badge ac-badge--muted">${escapeHtml(item.bucket)}</span></td>
              <td dir="ltr" class="${cls}" style="font-weight:700">${sign}${item.delta}</td>
              <td dir="ltr">${item.balanceAfter}</td>
            </tr>`
          })
          .join('')}</tbody></table></div>`
      }
    }
  }

  // Load rewards, personal codes & referrals
  const loadRewardsAndReferrals = async () => {
    const [rwReply, promoReply, refReply] = await Promise.all([
      api.myRewards(),
      api.myPersonalPromos(),
      api.myReferrals(),
    ])

    if (rwReply.ok) {
      const bal = rwReply.body.wallet.balance
      const catalog = rwReply.body.catalog ?? []
      const label = root.querySelector<HTMLElement>(
        '[data-nearest-reward-label]',
      )
      const bar = root.querySelector<HTMLElement>('[data-nearest-reward-bar]')
      const card = root.querySelector<HTMLElement>(
        '[data-rewards-progress-card]',
      )
      const sorted = [...catalog].sort((a, b) => a.pointsCost - b.pointsCost)
      const nextTarget = sorted.find((c) => c.pointsCost > bal) ?? sorted[0]
      if (card && label && bar && nextTarget) {
        const pct = Math.min(
          100,
          Math.round((bal * 100) / nextTarget.pointsCost),
        )
        const diff = Math.max(0, nextTarget.pointsCost - bal)
        const title = locale === 'fa' ? nextTarget.titleFa : nextTarget.titleEn
        label.textContent =
          diff > 0
            ? `${fmtNum(bal, locale)} ${copy.nearestRewardPrefix} ${title} (${fmtNum(diff, locale)} ${copy.pointsNeeded})`
            : `${fmtNum(bal, locale)} ${copy.kpiPoints} — ${title}`
        bar.style.inlineSize = `${pct}%`
      } else if (card) {
        card.hidden = true
      }

      const catEl = root.querySelector<HTMLElement>('[data-rewards-catalog]')
      if (catEl) {
        catEl.innerHTML = catalog
          .map((item) => {
            const title = locale === 'fa' ? item.titleFa : item.titleEn
            const desc =
              locale === 'fa' ? item.descriptionFa : item.descriptionEn
            const affordable =
              bal >= item.pointsCost &&
              (item.stockRemaining === null || item.stockRemaining > 0)
            return `<article class="ac-reward-card">
              <div>
                <span class="ac-badge ac-badge--flag">${fmtNum(item.pointsCost, locale)} ${escapeHtml(copy.kpiPoints)}</span>
                <h3 style="margin:0.5rem 0 0.25rem;font-size:1rem">${escapeHtml(title)}</h3>
                <p class="ac__hint" style="margin:0">${escapeHtml(desc)}</p>
              </div>
              <button
                type="button"
                class="ac__btn"
                data-redeem-reward="${escapeHtml(item.slug)}"
                ${affordable ? '' : 'disabled'}
              >${escapeHtml(affordable ? copy.redeemRewardBtn : copy.notEnoughPoints)}</button>
            </article>`
          })
          .join('')

        catEl
          .querySelectorAll<HTMLButtonElement>('[data-redeem-reward]')
          .forEach((btn) => {
            btn.addEventListener('click', async () => {
              const slug = btn.dataset.redeemReward ?? ''
              btn.disabled = true
              const noteEl = root.querySelector<HTMLElement>(
                '[data-reward-redeem-note]',
              )
              const res = await api.redeemReward(slug)
              if (!res.ok) {
                sayEl(noteEl, errorText(res.code, copy), 'no')
                btn.disabled = false
                return
              }
              const code = res.body.redemption.issuedCode
              sayEl(
                noteEl,
                code ? `${copy.rewardRedeemed} (${code})` : copy.rewardRedeemed,
                'ok',
              )
              const fresh = await api.me(true)
              if (fresh) refreshHero(fresh)
              await Promise.all([
                loadRewardsAndReferrals(),
                loadCredits(),
                loadAccess(),
              ])
            })
          })
      }
    }

    const discEl = root.querySelector<HTMLElement>('[data-my-discounts]')
    if (discEl && promoReply.ok) {
      const codes = promoReply.body.items ?? []
      if (!codes.length) {
        discEl.innerHTML = `<p class="ac__intro">${escapeHtml(copy.noPersonalCodes)}</p>`
      } else {
        discEl.innerHTML = `<div class="ac-course-grid">${codes
          .map((c) => {
            const title = (locale === 'fa' ? c.titleFa : c.titleEn) || c.kind
            const used =
              c.maxUsesTotal !== null && c.usedCount >= c.maxUsesTotal
            return `<div class="ac-card" style="padding:var(--s3)">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
                <strong>${escapeHtml(title)}</strong>
                <span class="ac-badge ${used || !c.isActive ? 'ac-badge--muted' : ''}">${used ? '✓' : fmtDate(c.expiresAt, locale)}</span>
              </div>
              <div class="ac__actions" style="margin-block-start:0.65rem">
                <span class="ac-code-pill" dir="ltr">${escapeHtml(c.code)}</span>
                <button type="button" class="ac__btn ac__btn--quiet" data-copy-code="${escapeHtml(c.code)}">${escapeHtml(copy.copyCode)}</button>
              </div>
            </div>`
          })
          .join('')}</div>`

        discEl
          .querySelectorAll<HTMLButtonElement>('[data-copy-code]')
          .forEach((btn) => {
            btn.addEventListener('click', () => {
              copyText(btn.dataset.copyCode ?? '', btn, copy)
            })
          })
      }
    }

    if (refReply.ok) {
      const r = refReply.body
      const codePill = root.querySelector<HTMLElement>('[data-referral-code]')
      if (codePill) codePill.textContent = r.code
      const offer = root.querySelector<HTMLElement>('[data-referral-offer]')
      if (offer) {
        offer.textContent =
          locale === 'fa'
            ? `با دعوت هر دوست، پس از تأیید ایمیل او، ${fmtNum(r.config.referrerCredits, locale)} اعتبار و ${fmtNum(r.config.referrerPoints, locale)} امتیاز دریافت می‌کنید.`
            : `Earn ${r.config.referrerCredits} credits and ${r.config.referrerPoints} points when a friend joins with your link and verifies their email.`
      }
      const setRef = (sel: string, n: number) => {
        const node = root.querySelector<HTMLElement>(sel)
        if (node) node.textContent = fmtNum(n, locale)
      }
      setRef('[data-ref-signed]', r.stats.signedUp)
      setRef('[data-ref-rewarded]', r.stats.rewarded)
      setRef('[data-ref-credits]', r.stats.creditsEarned)

      const copyBtn = root.querySelector<HTMLButtonElement>(
        '[data-copy-referral]',
      )
      if (copyBtn) {
        copyBtn.onclick = () =>
          copyText(r.links[locale] || r.code, copyBtn, copy)
      }

      const listEl = root.querySelector<HTMLElement>('[data-referral-list]')
      if (listEl) {
        if (!r.items.length) {
          listEl.innerHTML = `<p class="ac__hint">${escapeHtml(copy.noReferralsYet)}</p>`
        } else {
          listEl.innerHTML = `<div class="ac-table-wrap"><table class="ac-table"><tbody>${r.items
            .map(
              (item) => `<tr>
                <td>${escapeHtml(item.referredDisplay)}</td>
                <td><span class="ac-badge ${item.status === 'rewarded' ? '' : 'ac-badge--muted'}">${escapeHtml(item.status)}</span></td>
                <td>${fmtDate(item.createdAt, locale)}</td>
              </tr>`,
            )
            .join('')}</tbody></table></div>`
        }
      }
    }
  }

  await Promise.all([
    loadCourses(),
    loadAccess(),
    loadCredits(),
    loadRewardsAndReferrals(),
  ])

  // Avatar upload / delete
  const avatarInput = root.querySelector<HTMLInputElement>(
    '[data-avatar-input]',
  )
  const avatarNote = root.querySelector<HTMLElement>(
    '[data-account-avatar-note]',
  )
  avatarInput?.addEventListener('change', async () => {
    const file = avatarInput.files?.[0]
    if (!file) return
    sayEl(avatarNote, copy.working, 'ok')
    const reply = await api.uploadAvatar(file)
    avatarInput.value = ''
    if (!reply.ok) {
      sayEl(avatarNote, errorText(reply.code, copy), 'no')
      return
    }
    sayEl(avatarNote, copy.avatarSaved, 'ok')
    const fresh = await api.me(true)
    if (fresh) refreshHero(fresh)
  })

  root
    .querySelector<HTMLButtonElement>('[data-avatar-delete]')
    ?.addEventListener('click', async () => {
      const reply = await api.deleteAvatar()
      if (!reply.ok) {
        sayEl(avatarNote, errorText(reply.code, copy), 'no')
        return
      }
      sayEl(avatarNote, copy.settingsSaved, 'ok')
      const fresh = await api.me(true)
      if (fresh) refreshHero(fresh)
    })

  // Profile form submit
  onSubmit(root, '[data-account-profile]', async () => {
    say(root, '', 'ok', 'profile-note')
    const reply = await api.updateProfile({
      displayName: value(root, 'displayName'),
      handle: value(root, 'handle'),
      locale: localeField?.value ?? account.locale,
      timezone: value(root, 'timezone') || 'Asia/Tehran',
      bio: bioField?.value ?? '',
      publicProfile: publicField?.checked === true,
    })
    say(
      root,
      reply.ok ? copy.settingsSaved : errorText(reply.code, copy),
      reply.ok ? 'ok' : 'no',
      'profile-note',
    )
    if (reply.ok) {
      const fresh = await api.me(true)
      if (fresh) refreshHero(fresh)
    }
  })

  // Promo redeem
  onSubmit(root, '[data-promo-redeem-form]', async (form) => {
    const noteEl = root.querySelector<HTMLElement>('[data-promo-redeem-note]')
    const reply = await api.redeemPromo(value(root, 'promoCode'))
    if (!reply.ok) {
      sayEl(noteEl, errorText(reply.code, copy), 'no')
      return
    }
    form.reset()
    const msg =
      reply.body.redemption.grantedCredits > 0
        ? `${fmtNum(reply.body.redemption.grantedCredits, locale)} ${copy.redeemDoneCredits}`
        : copy.redeemDoneAccess
    sayEl(noteEl, msg, 'ok')
    const fresh = await api.me(true)
    if (fresh) refreshHero(fresh)
    await Promise.all([loadAccess(), loadCredits()])
  })

  // Password, email, claim sync, export, close, signout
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
          : reply.code === 'CREDENTIALS_INVALID'
            ? copy.errCurrentPassword
            : errorText(reply.code, copy),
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
      reply.ok
        ? copy.settingsEmailSent
        : reply.code === 'CREDENTIALS_INVALID'
          ? copy.errCurrentPassword
          : errorText(reply.code, copy),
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
    if (reply.ok) {
      const fresh = await api.me(true)
      if (fresh) refreshHero(fresh)
      await Promise.all([loadCourses(), loadRewardsAndReferrals()])
    }
  })

  root
    .querySelector<HTMLButtonElement>('[data-account-export]')
    ?.addEventListener('click', async () => {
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
      say(
        root,
        reply.code === 'CREDENTIALS_INVALID'
          ? copy.errCurrentPassword
          : errorText(reply.code, copy),
        'no',
        'close-note',
      )
      return
    }
    api.clearHeaderCache()
    say(root, copy.settingsClosed, 'ok', 'close-note')
    if (panel) panel.hidden = true
  })

  root
    .querySelector<HTMLButtonElement>('[data-account-signout]')
    ?.addEventListener('click', async () => {
      await api.logout()
      location.assign(href(root, 'next'))
    })
}

// ---------------------------------------------------------------------------
// Opt-in Public Member Profile
// ---------------------------------------------------------------------------

async function publicProfilePage(
  root: Root,
  copy: AccountCopy,
  locale: AccountLocale,
): Promise<void> {
  const handle = (new URLSearchParams(location.search).get('u') ?? '').trim()
  const loading = root.querySelector<HTMLElement>(
    '[data-public-profile-loading]',
  )
  const empty = root.querySelector<HTMLElement>('[data-public-profile-empty]')
  const body = root.querySelector<HTMLElement>('[data-public-profile-body]')

  if (!handle) {
    if (loading) loading.hidden = true
    if (empty) empty.hidden = false
    return
  }

  const reply = await api.fetchPublicProfile(handle)
  if (loading) loading.hidden = true
  if (!reply.ok || !reply.body.profile) {
    if (empty) empty.hidden = false
    return
  }

  const p = reply.body.profile
  if (body) body.hidden = false
  renderAvatarEl(root.querySelector('[data-pub-avatar]'), p)
  const nameEl = root.querySelector<HTMLElement>('[data-pub-name]')
  if (nameEl) nameEl.textContent = p.displayName || `@${p.handle}`
  const handleEl = root.querySelector<HTMLElement>('[data-pub-handle]')
  if (handleEl) handleEl.textContent = `@${p.handle}`
  const joinedEl = root.querySelector<HTMLElement>('[data-pub-joined]')
  if (joinedEl)
    joinedEl.textContent = `${copy.joinedAt}: ${fmtDate(p.joinedAt, locale)}`
  const bioEl = root.querySelector<HTMLElement>('[data-pub-bio]')
  if (bioEl) bioEl.textContent = p.bio

  const coursesEl = root.querySelector<HTMLElement>('[data-pub-courses]')
  if (coursesEl) coursesEl.textContent = fmtNum(p.coursesCompleted, locale)
  const lessonsEl = root.querySelector<HTMLElement>('[data-pub-lessons]')
  if (lessonsEl) lessonsEl.textContent = fmtNum(p.lessonsDone, locale)

  const badgesWrap = root.querySelector<HTMLElement>('[data-pub-badges-wrap]')
  const badgesEl = root.querySelector<HTMLElement>('[data-pub-badges]')
  if (badgesWrap && badgesEl && p.badges.length) {
    badgesWrap.hidden = false
    badgesEl.innerHTML = p.badges
      .map(
        (b) =>
          `<li class="ac-badge ac-badge--flag">${escapeHtml(b.title)}</li>`,
      )
      .join('')
  }

  const enrEl = root.querySelector<HTMLElement>('[data-pub-enrollments]')
  if (enrEl) {
    enrEl.innerHTML = p.enrollments.length
      ? p.enrollments
          .map(
            (e) => `<article class="ac-course-card">
              <div class="ac-course-card__head">
                <span class="ac-course-card__title">${escapeHtml(e.courseTitle)}</span>
                <span class="ac-badge">${fmtNum(e.percentComplete, locale)}%</span>
              </div>
              <div class="ac-bar"><span style="inline-size:${e.percentComplete}%"></span></div>
            </article>`,
          )
          .join('')
      : `<p class="ac__intro">${escapeHtml(copy.settingsNoEnrollments)}</p>`
  }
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
  'public-profile': publicProfilePage,
}

export function mountAccount(root: Root): void {
  const page = root.dataset.account ?? ''
  const locale = (root.dataset.locale === 'en' ? 'en' : 'fa') as AccountLocale
  const run = PAGES[page]
  if (run) void run(root, accountCopy(locale), locale)
}
