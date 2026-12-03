/** Progress page (Learning v2 P4-08). Reads the store and the game settings. */
import { badgeSvg } from './badge-icons'
import { on } from './events'
import { gameData } from './game'
import {
  chapterMastered,
  currentStreak,
  dayKey,
  levelName,
  levelOf,
  shiftDay,
  weekKey,
} from './game-model'
import { exportProgress, importProgress, load, save } from './progress'
import { fmt, num } from './reader-strings'
import {
  createCode,
  formatCode,
  linkCode,
  syncNow,
  syncState,
  unlink,
  type SyncResult,
} from './sync'

interface MeCourse {
  slug: string
  title: string
  href: string
  lessons: string[]
  chapters: { slug: string; title: string; quizzes: Record<string, string[]> }[]
}

interface MeData {
  courses: MeCourse[]
  t: Record<string, string>
  locale: string
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/** 12 weeks × 7 days, newest week last; darker = more reading. */
function heatSvg(
  days: Record<string, { s: number }>,
  now: number,
  rtl: boolean,
  alt: string,
): string {
  const start = shiftDay(weekKey(dayKey(now)), -77)
  const cell = 14
  let out = ''
  for (let w = 0; w < 12; w++) {
    for (let d = 0; d < 7; d++) {
      const key = shiftDay(start, w * 7 + d)
      if (key > dayKey(now)) continue
      const s = days[key]?.s ?? 0
      const lvl = s >= 1200 ? 3 : s >= 600 ? 2 : s > 0 ? 1 : 0
      const x = (rtl ? 11 - w : w) * cell
      out += `<rect x="${x}" y="${d * cell}" width="12" height="12" rx="2"${lvl ? ` class="h${lvl}"` : ''}><title>${key} · ${Math.round(s / 60)}′</title></rect>`
    }
  }
  return `<svg class="lx-heat" viewBox="0 0 ${12 * cell} ${7 * cell}" width="${12 * cell * 2}" role="img" aria-label="${esc(alt)}">${out}</svg>`
}

export function mountMe(root: HTMLElement): void {
  let me: MeData
  try {
    me = JSON.parse(
      document.getElementById('lx-me')?.textContent ?? '',
    ) as MeData
  } catch {
    return
  }
  const game = gameData()
  if (!game) return
  const t = me.t
  const rtl = document.documentElement.dir === 'rtl'
  const $ = (k: string) => root.querySelector<HTMLElement>(`[data-me="${k}"]`)
  const set = (k: string, text: string) => {
    const el = $(k)
    if (el) el.textContent = text
  }

  const draw = () => {
    const store = load()
    const g = store.game
    const now = Date.now()
    const lvl = levelOf(g.xp, game.level_step)
    const into = g.xp - (lvl - 1) * game.level_step
    set('level', fmt(t.gameLevel, { n: num(lvl) }))
    set('name', levelName(game.levels, lvl))
    set('xp', fmt(t.gameXp, { n: num(g.xp) }))
    $('bar')?.style.setProperty('width', `${(100 * into) / game.level_step}%`)
    set('next', fmt(t.meNext, { n: num(game.level_step - into) }))
    set('streak', fmt(t.meStreakNow, { n: num(currentStreak(g, now)) }))
    set('best', fmt(t.meStreakBest, { n: num(g.streak.best) }))
    set(
      'today',
      fmt(t.gameGoal, {
        a: num(Math.floor((g.days[dayKey(now)]?.s ?? 0) / 60)),
        b: num(g.goal),
      }),
    )
    const heat = $('heat')
    if (heat) heat.innerHTML = heatSvg(g.days, now, rtl, t.meActivityAlt)

    const badges = $('badges')
    if (badges)
      badges.innerHTML = game.badges
        .map((b) => {
          const got = !!g.badges[b.slug]
          return `<li class="lx-badge${got ? '' : ' is-locked'}">${badgeSvg(b.icon)}<b>${esc(b.title)}</b><span>${esc(
            got ? b.description : `${t.meBadgeLocked} · ${b.description}`,
          )}</span></li>`
        })
        .join('')

    const mastery = $('mastery')
    if (mastery)
      mastery.innerHTML = me.courses
        .map((c) => {
          const done = c.lessons.filter(
            (s) => store.lessons[`${c.slug}/${s}`]?.done,
          ).length
          const rows = c.chapters
            .filter((ch) => Object.keys(ch.quizzes).length)
            .map((ch) => {
              let n = 0
              let right = 0
              for (const [slug, ids] of Object.entries(ch.quizzes)) {
                const quiz = store.lessons[`${c.slug}/${slug}`]?.quiz ?? {}
                for (const id of ids) {
                  n += 1
                  if (quiz[id]?.ok) right += 1
                }
              }
              const p = n ? Math.round((100 * right) / n) : 0
              const star = chapterMastered(store, c.slug, ch.quizzes)
                ? ' ★'
                : ''
              return `<tr><th scope="row"><a href="${esc(c.href)}#${esc(ch.slug)}">${esc(ch.title)}</a></th><td><div class="lx-me__bar" style="width:140px"><span style="width:${p}%"></span></div></td><td dir="ltr">${num(p)}%${star}</td></tr>`
            })
            .join('')
          return `<h3><a href="${esc(c.href)}">${esc(c.title)}</a></h3><p class="lx-label">${esc(
            fmt(t.meLessons, { a: num(done), b: num(c.lessons.length) }),
          )}</p><table><tbody>${rows}</tbody></table>`
        })
        .join('')

    const exams = $('exams')
    if (exams) {
      const titles = new Map<string, string>()
      me.courses.forEach((c) =>
        c.chapters.forEach((ch) =>
          titles.set(`${c.slug}/${ch.slug}`, `${c.title} · ${ch.title}`),
        ),
      )
      const rows = Object.entries(store.exams)
        .flatMap(([k, list]) => list.map((r) => ({ k, ...r })))
        .sort((a, b) => b.at - a.at)
        .slice(0, 20)
        .map(
          (r) =>
            `<tr><th scope="row">${esc(titles.get(r.k) ?? r.k)}</th><td dir="ltr">${num(r.score)}/${num(r.max)}</td><td>${new Date(r.at).toLocaleDateString(me.locale === 'fa' ? 'fa-IR' : 'en-GB')}</td></tr>`,
        )
      exams.innerHTML = rows.length
        ? `<table><tbody>${rows.join('')}</tbody></table>`
        : `<p class="lx-label">${esc(t.meNoExams)}</p>`
    }

    const goal = $('goal')
    if (goal && !goal.querySelector('input')) {
      for (const m of [10, 20, 30] as const) {
        const label = document.createElement('label')
        label.innerHTML = `<input type="radio" name="lx-goal" value="${m}"> ${esc(fmt(t.meGoalMin, { n: num(m) }))}`
        const input = label.querySelector('input')!
        input.checked = g.goal === m
        input.onchange = () => {
          load().game.goal = m
          save()
          draw()
        }
        goal.append(label)
      }
    }
    const celebrate = $('celebrate') as HTMLInputElement | null
    if (celebrate) celebrate.checked = g.celebrate
  }

  const celebrate = $('celebrate') as HTMLInputElement | null
  if (celebrate)
    celebrate.onchange = () => {
      load().game.celebrate = celebrate.checked
      save()
    }
  $('export')?.addEventListener('click', () => {
    const blob = new Blob([exportProgress()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `learning-progress-${dayKey(Date.now())}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  })
  const file = $('import') as HTMLInputElement | null
  if (file)
    file.onchange = async () => {
      const f = file.files?.[0]
      if (!f) return
      const ok = importProgress(await f.text())
      set('note', ok ? t.meImported : t.meImportBad)
      file.value = ''
      if (ok) location.reload()
    }
  on('game-changed', draw)
  draw()
  mountSync(root, t, me.locale)
}

/** The "sync across devices" section (P6-06). */
function mountSync(
  root: HTMLElement,
  t: Record<string, string>,
  locale: string,
): void {
  const $ = <T extends HTMLElement = HTMLElement>(k: string) =>
    root.querySelector<T>(`[data-me="${k}"]`)
  const off = $('sync-off')
  const onBox = $('sync-on')
  const note = $('sync-note')
  if (!off || !onBox || !note) return
  const say = (text: string) => (note.textContent = text)
  const failText: Record<SyncResult, string> = {
    ok: t.meSyncOk,
    bad: t.meSyncBad,
    gone: t.meSyncGone,
    busy: t.meSyncBusy,
    offline: t.meSyncOffline,
  }
  const show = () => {
    const st = syncState()
    off.hidden = !!st
    onBox.hidden = !st
    if (!st) return
    $('sync-code')!.textContent = formatCode(st.code)
    $('sync-at')!.textContent = fmt(t.meSyncAt, {
      t: new Date(st.at).toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    })
  }
  // Busy guard: one action at a time, buttons disabled meanwhile.
  const run = async (fn: () => Promise<SyncResult>, okText: string) => {
    const buttons = root.querySelectorAll<HTMLButtonElement>('.lx-sync button')
    buttons.forEach((b) => (b.disabled = true))
    const res = await fn()
    buttons.forEach((b) => (b.disabled = false))
    say(res === 'ok' ? okText : failText[res])
    show()
  }
  $('sync-new')?.addEventListener('click', () =>
    run(createCode, t.meSyncCreated),
  )
  $<HTMLFormElement>('sync-link')?.addEventListener('submit', (e) => {
    e.preventDefault()
    const input = (e.currentTarget as HTMLFormElement).elements.namedItem(
      'code',
    ) as HTMLInputElement
    void run(() => linkCode(input.value), t.meSyncLinked).then(() => {
      if (syncState()) input.value = ''
    })
  })
  $('sync-now')?.addEventListener('click', () => run(syncNow, t.meSyncOk))
  $('sync-unlink')?.addEventListener('click', () =>
    run(() => unlink(false), t.meSyncOff),
  )
  $('sync-delete')?.addEventListener('click', () => {
    if (confirm(t.meSyncDeleteAsk))
      void run(() => unlink(true), t.meSyncDeleted)
  })
  $('sync-copy')?.addEventListener('click', async () => {
    const st = syncState()
    if (!st) return
    try {
      await navigator.clipboard.writeText(formatCode(st.code))
      say(t.meSyncCopied)
    } catch {
      /* clipboard blocked: the code is on screen to copy by hand */
    }
  })
  show()
}
