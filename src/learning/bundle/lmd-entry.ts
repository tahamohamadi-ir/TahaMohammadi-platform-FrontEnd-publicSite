/**
 * Admin bundle, part 1 (Learning v2 P2-02): the site's LMD compiler and the
 * registry as one ES module. The admin calls `renderPreview` and shows the
 * HTML in an iframe that loads part 2 (`widgets-entry.ts`), so the editor
 * preview is exactly what the site builds.
 */
import { compileLmd, type LmdIssue } from '../../lib/learning/lmd'
import { fmt, learningStrings } from '../../lib/learning/strings'
import { registryContract } from '../registry'

export { registryContract }
export type { LmdIssue }

export interface PreviewOptions {
  locale: 'fa' | 'en'
  glossary?: Record<string, { term: string; definition: string }>
}

export interface PreviewResult {
  /** Body markup for the preview document, strings script included. */
  html: string
  issues: LmdIssue[]
  widgets: string[]
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

export function renderPreview(
  source: string,
  { locale, glossary }: PreviewOptions,
): PreviewResult {
  const out = compileLmd(source, { locale, glossary, glossaryHref: '#' })
  const t = learningStrings[locale]
  const digits = (n: number) =>
    locale === 'fa' ? n.toLocaleString('fa-IR') : String(n)
  const clientStrings = JSON.stringify(
    Object.fromEntries(
      Object.entries(t).filter(
        ([k]) => !/^(me[A-Z]|game[A-Z]|courseMap|mapLegend|chXray)/.test(k),
      ),
    ),
  ).replace(/</g, '\u003c')
  const steps = out.steps
    .map(
      (s, i) =>
        `<section class="lx-step" id="${esc(s.id)}" data-core="${s.core ? 1 : 0}">` +
        `<p class="lx-step__kicker lx-label">${esc(fmt(t.stepOf, { i: digits(i + 1), n: digits(out.steps.length) }))}</p>` +
        `<h2 class="lx-step__title">${s.titleHtml}</h2>` +
        `<div class="lx-step__body">${s.html}</div>` +
        (s.stageHtml
          ? `<div class="lx-step__stage">${s.stageHtml}</div>`
          : '') +
        `</section>`,
    )
    .join('')
  const intro = out.introHtml
    ? `<div class="lx-intro lx-step__body">${out.introHtml}</div>`
    : ''
  return {
    html:
      `<script type="application/json" id="lx-strings">${clientStrings}</script>` +
      `<div class="lx-preview lx-reader"><div class="lx-steps">${intro}${steps}</div></div>`,
    issues: out.issues,
    widgets: out.widgets,
  }
}
