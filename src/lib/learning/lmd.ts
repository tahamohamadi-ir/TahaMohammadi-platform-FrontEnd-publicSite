/**
 * Lesson Markdown (LMD v1) → static HTML, at build time (Learning plan §4, P-L01).
 *
 * Markdown + GFM + LaTeX ($…$, $$…$$) + directives (remark-directive) + fenced
 * YAML blocks (quiz, cards, widget, conceptmap). Raw HTML in the source is
 * dropped. Math is rendered by KaTeX here, so pages need no math script.
 * Interactive pieces are custom elements (`lx-*`) whose markup is complete and
 * readable without JavaScript.
 */
import katex from 'katex'
import rehypeKatex from 'rehype-katex'
import rehypeStringify from 'rehype-stringify'
import remarkDirective from 'remark-directive'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { parse as parseYaml } from 'yaml'
import type { Locale } from '../navigation'
import { fmt, learningStrings, type LearningStrings } from './strings'
import {
  formula,
  normalizeConfig,
  readoutHtml,
  reaches,
  renderVectorsSvg,
  targetOnSpan,
  det,
  num,
  C_MAX,
  C_MIN,
  C_STEP,
} from '../../learning/widgets/vectors-model'
import {
  eqText,
  normalizeLines,
  renderLinesSvg,
  solveLines,
  A_RANGE,
  C_RANGE,
} from '../../learning/widgets/lines-model'
import {
  apply as applyRowOp,
  changedRows,
  determinant,
  matrixHtml,
  opLabel,
  parseOp,
  toMatrix,
  type RowOp,
} from '../../learning/widgets/rowops-model'
import {
  normalizeMatrix2d,
  readoutHtml as m2Readout,
  renderMatrix2dSvg,
} from '../../learning/widgets/matrix2d-model'
import { normalizeChart, renderChartSvg } from './chart'
import { normalizeDiagram, renderDiagramSvg, SYM_COLOR } from './diagram'

export interface LmdMedia {
  url: string
  alt?: string
  altFa?: string
  altEn?: string
}

export interface LmdContext {
  locale: Locale
  glossaryHref?: string
  glossary?: Record<string, { term: string; definition: string }>
  media?: Record<string, LmdMedia>
}

export interface LmdIssue {
  line: number
  code: string
  message: string
}

export interface LmdStep {
  id: string
  title: string
  titleHtml: string
  html: string
  stageHtml: string
  core: boolean
}

export interface QuizSpec {
  id: string
  type: string
  points: number
  tags: string[]
}

export interface CardSpec {
  id: string
  kind: string
  qHtml: string
  aHtml: string
}

export interface LmdResult {
  introHtml: string
  steps: LmdStep[]
  quizzes: QuizSpec[]
  cards: CardSpec[]
  widgets: string[]
  issues: LmdIssue[]
}

interface MdNode {
  type: string
  children?: MdNode[]
  name?: string
  attributes?: Record<string, string | null | undefined> | null
  value?: string
  lang?: string | null
  meta?: string | null
  depth?: number
  ordered?: boolean
  data?: Record<string, unknown>
  position?: { start: { line: number } }
}

const BOXES = new Set([
  'intuition',
  'definition',
  'theorem',
  'example',
  'pitfall',
  'note',
  'summary',
  'xray',
  'exercise',
  'feynman',
])
const NON_CORE = new Set(['intuition', 'example', 'note', 'proof', 'depth'])
const ICON: Record<string, string> = {
  intuition: 'int',
  definition: 'def',
  theorem: 'rule',
  example: 'ex',
  pitfall: 'pit',
  note: 'ex',
  summary: 'sum',
  xray: 'sum',
  exercise: 'task',
  feynman: 'int',
}
const KATEX_MACROS = {
  '\\R': '\\mathbb{R}',
  '\\rank': '\\operatorname{rank}',
  '\\nullity': '\\operatorname{nullity}',
  '\\proj': '\\operatorname{proj}',
}

const parser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkDirective)
const KATEX_OPTIONS = {
  macros: KATEX_MACROS,
  throwOnError: false,
  strict: false,
  // Only \htmlClass, which \cl and \hl expand to (Learning v2 P3-06, P3-08).
  trust: (ctx: { command: string }) => ctx.command === '\\htmlClass',
} as const
const toHtml = unified()
  .use(remarkRehype)
  .use(rehypeKatex, KATEX_OPTIONS)
  .use(rehypeStringify)

/** `\cl{name}{tex}` → coloured symbol, `\hl{tex}` → highlighted part. */
export function preprocessTex(tex: string): string {
  return tex
    .replace(/\\cl\{([\w-]+)\}\{/g, (_, name: string) => {
      const n = /^[1-4]$/.test(name) ? Number(name) : (SYM_COLOR[name] ?? 1)
      const sym = /^[1-4]$/.test(name) ? '' : ` lx-sym-${name}`
      return `\\htmlClass{lx-c-${n}${sym}}{`
    })
    .replace(/\\hl\{/g, '\\htmlClass{lx-hl}{')
}

function renderTex(tex: string, display: boolean): string {
  return katex.renderToString(preprocessTex(tex), {
    ...KATEX_OPTIONS,
    displayMode: display,
  })
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function plainText(nodes: MdNode[] | undefined): string {
  return (nodes ?? [])
    .map((n) => (n.value ?? '') + plainText(n.children))
    .join('')
    .trim()
}

function line(node: MdNode, offset: number): number {
  return (node.position?.start.line ?? 1) + offset
}

class Compiler {
  readonly t: LearningStrings
  readonly issues: LmdIssue[] = []
  readonly quizzes: QuizSpec[] = []
  readonly cards: CardSpec[] = []
  readonly widgets = new Set<string>()
  private slots: string[] = []
  private inPredict = 0

  constructor(
    readonly ctx: LmdContext,
    private readonly lineOffset = 0,
  ) {
    this.t = learningStrings[ctx.locale]
  }

  issue(node: MdNode, code: string, message: string) {
    this.issues.push({ line: line(node, this.lineOffset), code, message })
  }

  /** Render a list of top-level mdast nodes to HTML. */
  render(children: MdNode[]): string {
    this.slots = []
    const root: MdNode = {
      type: 'root',
      children: children
        .map((c) => this.transform(c))
        .filter(Boolean) as MdNode[],
    }
    const hast = toHtml.runSync(root as never)
    const html = String(toHtml.stringify(hast as never))
    return html.replace(
      /<lx-slot data-slot="(\d+)"><\/lx-slot>/g,
      (_, i: string) => this.slots[Number(i)] ?? '',
    )
  }

  /** Inline LMD (quiz prompts, choices, card text) → HTML without the wrapping <p>. */
  inline(text: string): string {
    const tree = parser.parse(String(text ?? '')) as MdNode
    const saved = this.slots
    const html = this.render(tree.children ?? [])
    this.slots = saved
    const m = html.match(/^<p>([\s\S]*)<\/p>$/)
    return m ? m[1] : html
  }

  private slot(html: string): MdNode {
    this.slots.push(html)
    return {
      type: 'lxSlot',
      data: {
        hName: 'lx-slot',
        hProperties: { dataSlot: String(this.slots.length - 1) },
      },
    }
  }

  private icon(name: string): MdNode {
    return {
      type: 'lxIcon',
      data: {
        hName: 'svg',
        hProperties: {
          className: ['lx-icon'],
          ariaHidden: 'true',
          viewBox: '0 0 14 14',
        },
        hChildren: [
          {
            type: 'element',
            tagName: 'use',
            properties: { href: `#lx-i-${ICON[name] ?? 'ex'}` },
            children: [],
          },
        ],
      },
    }
  }

  private takeLabel(node: MdNode): MdNode[] | null {
    const first = node.children?.[0]
    if (first && first.type === 'paragraph' && first.data?.directiveLabel) {
      node.children = node.children!.slice(1)
      return first.children ?? []
    }
    return null
  }

  transform(node: MdNode): MdNode | null {
    switch (node.type) {
      case 'containerDirective':
        return this.container(node)
      case 'leafDirective':
        return this.leaf(node)
      case 'textDirective':
        return this.textDirective(node)
      case 'code':
        return this.fence(node)
      case 'html':
        return null
      case 'math':
      case 'inlineMath':
        if (node.value && /\\(cl|hl)\{/.test(node.value)) {
          node.value = preprocessTex(node.value)
          const kids = node.data?.hChildren as { value?: string }[] | undefined
          if (kids?.[0]) kids[0].value = node.value
        }
        return node
      case 'heading':
        if (node.depth === 1) {
          this.issue(node, 'heading-h1', 'use ## for steps')
          node.depth = 2
        }
        break
    }
    if (node.children)
      node.children = node.children
        .map((c) => this.transform(c))
        .filter(Boolean) as MdNode[]
    return node
  }

  private container(node: MdNode): MdNode {
    const name = node.name ?? ''
    const label = this.takeLabel(node)
    if (name === 'predict') this.inPredict += 1
    node.children = (node.children ?? [])
      .map((c) => this.transform(c))
      .filter(Boolean) as MdNode[]
    if (name === 'predict') this.inPredict -= 1
    const t = this.t as unknown as Record<string, string>

    if (name === 'predict') {
      // Learning v2 P3-02: a guess (one quiz), then a hidden result.
      this.widgets.add('predict')
      node.data = {
        hName: 'lx-predict',
        hProperties: { className: ['lx-predict'] },
      }
      node.children.unshift({
        type: 'paragraph',
        data: { hProperties: { className: ['lx-predict__label'] } },
        children: [
          this.icon('intuition'),
          { type: 'text', value: `${t.predict}: ` },
          ...(label ?? []),
        ],
      })
      return node
    }
    if (name === 'reveal') {
      node.data = {
        hName: 'div',
        hProperties: { className: ['lx-predict__reveal'], dataReveal: '1' },
      }
      node.children.unshift({
        type: 'paragraph',
        data: { hProperties: { className: ['lx-box__label'] } },
        children: [
          { type: 'text', value: label ? plainText(label) : t.revealTitle },
        ],
      })
      return node
    }

    if (name === 'solution' || name === 'proof' || name === 'hint') {
      const ordered =
        node.children.length === 1 &&
        node.children[0].type === 'list' &&
        node.children[0].ordered
      if (ordered)
        node.children[0].data = { hProperties: { className: ['lx-steps'] } }
      const summary = label ? plainText(label) : t[name]
      node.data = {
        hName: 'details',
        hProperties: {
          className: [`lx-${name}`],
          ...(ordered ? { dataSteps: '1' } : {}),
        },
      }
      node.children.unshift({
        type: 'lxSummary',
        data: {
          hName: 'summary',
          hChildren: [{ type: 'text', value: summary }],
        },
      })
      return node
    }
    if (name === 'depth') {
      node.data = {
        hName: 'lx-depth',
        hProperties: { className: ['lx-depth'], dataCore: '0' },
      }
      return node
    }
    if (name === 'level') {
      const text = label ? plainText(label) : ''
      node.data = {
        hName: 'section',
        hProperties: { className: ['lx-depth__panel'], dataLabel: text },
      }
      node.children.unshift({
        type: 'paragraph',
        data: { hProperties: { className: ['lx-depth__label'] } },
        children: [{ type: 'text', value: text }],
      })
      return node
    }
    if (!BOXES.has(name)) {
      if (name !== 'stage')
        this.issue(node, 'unknown-directive', `unknown box ':::${name}'`)
      node.data = { hName: 'div', hProperties: { className: ['lx-box'] } }
      return node
    }
    node.data = {
      hName: 'aside',
      hProperties: {
        className: ['lx-box', `lx-box--${name}`],
        dataCore: NON_CORE.has(name) ? '0' : '1',
      },
    }
    node.children.unshift({
      type: 'paragraph',
      data: { hProperties: { className: ['lx-box__label'] } },
      children: [
        this.icon(name),
        ...(label ?? [{ type: 'text', value: t[name] ?? name }]),
      ],
    })
    return node
  }

  private leaf(node: MdNode): MdNode | null {
    if (node.name !== 'figure') {
      this.issue(node, 'unknown-directive', `unknown block '::${node.name}'`)
      return null
    }
    const attrs = node.attributes ?? {}
    const media = attrs.media
      ? this.ctx.media?.[String(attrs.media)]
      : undefined
    if (!media) {
      this.issue(
        node,
        'media-missing',
        `media ${attrs.media ?? '(none)'} is not available`,
      )
      return null
    }
    const alt =
      attrs.alt ??
      (this.ctx.locale === 'fa' ? media.altFa : media.altEn) ??
      media.alt ??
      ''
    const caption = attrs.caption ?? ''
    return this.slot(
      `<figure class="lx-figure"><img src="${esc(media.url)}" alt="${esc(alt)}" loading="lazy" decoding="async">${
        caption ? `<figcaption>${this.inline(caption)}</figcaption>` : ''
      }</figure>`,
    )
  }

  private textDirective(node: MdNode): MdNode {
    node.children = (node.children ?? [])
      .map((c) => this.transform(c))
      .filter(Boolean) as MdNode[]
    if (node.name === 'en') {
      node.data = { hName: 'bdi', hProperties: { lang: 'en', dir: 'ltr' } }
    } else if (node.name === 'term') {
      const id =
        node.attributes?.id ||
        plainText(node.children).toLowerCase().replace(/\s+/g, '-')
      const entry = this.ctx.glossary?.[id]
      node.data = {
        hName: 'a',
        hProperties: {
          className: ['lx-term'],
          href: `${this.ctx.glossaryHref ?? ''}#${id}`,
          ...(entry ? { title: entry.definition.replace(/\$/g, '') } : {}),
        },
      }
    } else {
      this.issue(
        node,
        'unknown-directive',
        `unknown inline ':${node.name}[...]'`,
      )
      node.data = { hName: 'span' }
    }
    return node
  }

  private fence(node: MdNode): MdNode {
    const lang = (node.lang ?? '').toLowerCase()
    if (
      ![
        'quiz',
        'cards',
        'widget',
        'conceptmap',
        'diagram',
        'derive',
        'chart',
      ].includes(lang)
    )
      return node
    let data: unknown
    try {
      data = parseYaml(node.value ?? '')
    } catch (err) {
      this.issue(node, 'yaml-error', (err as Error).message.split('\n')[0])
      return this.slot('')
    }
    if (lang === 'quiz')
      return this.slot(this.quiz(node, data as Record<string, unknown>))
    if (lang === 'cards') return this.slot(this.cardList(node, data))
    if (lang === 'diagram')
      return this.slot(this.diagram(node, data as Record<string, unknown>))
    if (lang === 'chart')
      return this.slot(this.chart(node, data as Record<string, unknown>))
    if (lang === 'derive')
      return this.slot(this.derive(node, data as Record<string, unknown>))
    if (lang === 'widget')
      return this.slot(
        this.widget(
          node,
          (node.meta ?? '').trim().split(/\s+/)[0],
          data as Record<string, unknown>,
        ),
      )
    return this.slot(this.conceptmap(data as Record<string, unknown>))
  }

  private quiz(node: MdNode, q: Record<string, unknown>): string {
    if (
      !q ||
      typeof q !== 'object' ||
      !q.id ||
      !q.type ||
      (!q.prompt && !this.inPredict)
    ) {
      this.issue(node, 'quiz-missing-field', 'quiz needs id, type and prompt')
      return ''
    }
    const id = String(q.id)
    const type = String(q.type)
    const t = this.t
    this.quizzes.push({
      id,
      type,
      points: typeof q.points === 'number' ? q.points : 1,
      tags: Array.isArray(q.tags) ? q.tags.map(String) : [],
    })
    this.widgets.add('quiz')
    const domId = `lx-${id}`
    const choices = Array.isArray(q.choices)
      ? q.choices.map((c) => this.inline(String(c)))
      : []
    let body = ''
    let answerText = ''
    if (type === 'mcq' || type === 'multi' || type === 'tf') {
      const opts =
        type === 'tf' && !choices.length
          ? [this.t.tfTrue, this.t.tfFalse]
          : choices
      const input = type === 'multi' ? 'checkbox' : 'radio'
      body = `<div class="lx-choices">${opts
        .map(
          (c, i) =>
            `<label class="lx-choice"><input type="${input}" name="${domId}" value="${i}"><span>${c}</span></label>`,
        )
        .join('')}</div>`
      const answers = Array.isArray(q.answer) ? q.answer : [q.answer]
      answerText = answers
        .map(
          (a) => opts[typeof a === 'boolean' ? (a ? 0 : 1) : Number(a)] ?? '',
        )
        .join('، ')
    } else if (type === 'numeric' || type === 'vector' || type === 'matrix') {
      const expected = Array.isArray(q.answer) ? q.answer.flat() : [q.answer]
      const labels = Array.isArray(q.labels)
        ? q.labels.map(String)
        : expected.map((_, i) => (expected.length > 1 ? `x${i + 1}` : ''))
      const cols =
        type === 'matrix' &&
        Array.isArray(q.answer) &&
        Array.isArray(q.answer[0])
          ? (q.answer[0] as unknown[]).length
          : 0
      body = `<div class="lx-fields${cols ? ' lx-fields--matrix' : ''}"${cols ? ` style="--cols:${cols}"` : ''}>${expected
        .map(
          (_, i) =>
            `<span class="lx-field">${labels[i] ? `<label for="${domId}-${i}">${esc(labels[i])} =</label>` : ''}<input id="${domId}-${i}" inputmode="decimal" autocomplete="off" dir="ltr"${labels[i] ? '' : ` aria-label="${esc(t.answer)}"`}></span>`,
        )
        .join('')}</div>`
      answerText = expected
        .map(
          (v, i) =>
            `${labels[i] ? `${esc(labels[i])} = ` : ''}${esc(String(v))}`,
        )
        .join('، ')
    } else if (type === 'text') {
      body = `<textarea class="lx-textarea" rows="4" aria-label="${esc(t.answer)}"></textarea>`
      answerText = this.inline(String(q.model_answer ?? ''))
    } else if (type === 'spot') {
      // Learning v2 P3-01: find the wrong line of a worked solution.
      const lines = Array.isArray(q.lines) ? q.lines.map(String) : []
      body = `<ol class="lx-choices lx-spot">${lines
        .map(
          (l, i) =>
            `<li><label class="lx-choice"><input type="radio" name="${domId}" value="${i}"><span>${this.inline(l)}</span></label></li>`,
        )
        .join('')}</ol>`
      answerText = lines[Number(q.answer)]
        ? `${Number(q.answer) + 1}. ${this.inline(lines[Number(q.answer)])}`
        : ''
    } else if (type === 'order') {
      const items = Array.isArray(q.items) ? q.items.map(String) : []
      const answer = Array.isArray(q.answer) ? q.answer.map(Number) : []
      body = `<p class="lx-quiz__hint-line">${esc(t.orderHint)}</p><ol class="lx-order">${items
        .map(
          (it, i) =>
            `<li data-i="${i}"><span class="lx-order__item">${this.inline(it)}</span>` +
            `<span class="lx-order__btns" hidden><button type="button" class="lx-btn" data-up aria-label="${esc(t.up)}">↑</button><button type="button" class="lx-btn" data-down aria-label="${esc(t.down)}">↓</button></span></li>`,
        )
        .join('')}</ol>`
      answerText = `<ol>${answer.map((i) => `<li>${this.inline(items[i] ?? '')}</li>`).join('')}</ol>`
    } else if (type === 'match' || type === 'sort') {
      // match: left[i] ↔ right[answer]; sort: items[i] → bins[answer]
      const left = (
        type === 'match'
          ? Array.isArray(q.left)
            ? q.left
            : []
          : Array.isArray(q.items)
            ? q.items
            : []
      ).map(String)
      const right = (
        type === 'match'
          ? Array.isArray(q.right)
            ? q.right
            : []
          : Array.isArray(q.bins)
            ? q.bins
            : []
      ).map(String)
      const rightHtml = right.map((r) => this.inline(r))
      const want: number[] =
        type === 'match' && Array.isArray(q.answer)
          ? left.map((_, i) => {
              const pair = (q.answer as unknown[]).find(
                (p) => Array.isArray(p) && Number(p[0]) === i,
              ) as unknown[] | undefined
              return pair ? Number(pair[1]) : -1
            })
          : Array.isArray(q.answer)
            ? q.answer.map(Number)
            : []
      q = { ...q, answer: want }
      body = `<div class="lx-pairs">${left
        .map(
          (l, i) =>
            `<fieldset class="lx-pair" data-group="${i}"><legend>${this.inline(l)}</legend><div class="lx-pair__opts">${rightHtml
              .map(
                (r, k) =>
                  `<label class="lx-chip"><input type="radio" name="${domId}-${i}" value="${k}"><span>${r}</span></label>`,
              )
              .join('')}</div></fieldset>`,
        )
        .join('')}</div>`
      answerText = `<ul>${left
        .map(
          (l, i) => `<li>${this.inline(l)} → ${rightHtml[want[i]] ?? ''}</li>`,
        )
        .join('')}</ul>`
    } else if (type === 'fill') {
      // \square slots in a formula become numbered boxes with an input each.
      const tex = String(q.tex ?? '')
      let k = 0
      const shown = tex.replace(
        /\\square/g,
        () => `\\boxed{\\scriptstyle ${++k}}`,
      )
      const expected = Array.isArray(q.answer) ? q.answer.flat() : [q.answer]
      body =
        `<div class="lx-fill__tex" dir="ltr">${renderTex(shown, true)}</div>` +
        `<div class="lx-fields">${expected
          .map(
            (_, i) =>
              `<span class="lx-field"><label for="${domId}-${i}">${i + 1} =</label><input id="${domId}-${i}" inputmode="decimal" autocomplete="off" dir="ltr"></span>`,
          )
          .join('')}</div>`
      answerText = expected
        .map((v, i) => `${i + 1} = ${esc(String(v))}`)
        .join('، ')
    } else {
      this.issue(
        node,
        'quiz-bad-type',
        `quiz type '${type}' is not rendered yet`,
      )
    }
    const config = {
      type,
      answer: q.answer,
      tol: typeof q.tol === 'number' ? q.tol : 1e-9,
      drawOn: q.draw_on ? `lx-${String(q.draw_on)}` : '',
      explain: q.explain ? this.inline(String(q.explain)) : '',
      hint: q.hint ? this.inline(String(q.hint)) : '',
      tags: Array.isArray(q.tags) ? q.tags.map(String) : [],
      predict: this.inPredict > 0,
      // Learning v2 P3-01: wrong answer (as "i" or "i,j") → targeted note.
      feedback:
        q.feedback && typeof q.feedback === 'object'
          ? Object.fromEntries(
              Object.entries(q.feedback as Record<string, unknown>).map(
                ([k, v]) => [k, this.inline(String(v))],
              ),
            )
          : {},
    }
    const explain = config.explain ? `<p>${config.explain}</p>` : ''
    return (
      `<lx-quiz class="lx-quiz" id="${domId}" data-type="${esc(type)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(config).replace(/</g, '\\u003c')}</script>` +
      (q.prompt
        ? `<p class="lx-quiz__q">${this.inline(String(q.prompt))}</p>`
        : '') +
      body +
      `<div class="lx-quiz__row" hidden><button type="button" class="lx-btn lx-btn--primary" data-check>${esc(t.check)}</button></div>` +
      `<p class="lx-feedback" aria-live="polite"></p>` +
      (config.hint
        ? `<p class="lx-quiz__hint" hidden>${config.hint}</p>`
        : '') +
      `<details class="lx-reveal"><summary>${esc(t.answer)}</summary><p>${answerText}</p>${explain}</details>` +
      `</lx-quiz>`
    )
  }

  private cardList(node: MdNode, data: unknown): string {
    if (!Array.isArray(data)) {
      this.issue(node, 'yaml-error', 'cards must be a list')
      return ''
    }
    const t = this.t
    const kindLabel: Record<string, string> = {
      why: t.cardWhy,
      cloze: t.cardCloze,
      apply: t.cardApply,
    }
    this.widgets.add('cards')
    const items = data
      .filter(
        (c): c is Record<string, unknown> =>
          !!c && typeof c === 'object' && !!(c as Record<string, unknown>).id,
      )
      .map((c) => {
        const id = String(c.id)
        const kind = String(c.kind ?? 'why')
        const q = String(c.q ?? '')
        const cloze = q.match(/\{\{(.+?)\}\}/)
        const qHtml = this.inline(q.replace(/\{\{(.+?)\}\}/g, '____'))
        const aHtml = c.a ? this.inline(String(c.a)) : esc(cloze?.[1] ?? '')
        this.cards.push({ id, kind, qHtml, aHtml })
        return (
          `<article class="lx-card" data-card="${esc(id)}"><p class="lx-card__kind">${esc(kindLabel[kind] ?? kind)}</p>` +
          `<p class="lx-card__q">${qHtml}</p><details class="lx-card__a"><summary>${esc(t.show)}</summary><p>${aHtml}</p></details></article>`
        )
      })
      .join('')
    return `<lx-cards class="lx-cards"><h3 class="lx-cards__title">${esc(t.cardsTitle)}</h3><div class="lx-cards__grid">${items}</div></lx-cards>`
  }

  private widget(
    node: MdNode,
    name: string,
    raw: Record<string, unknown>,
  ): string {
    if (name === 'lines') return this.lines(node, raw)
    if (name === 'rowops') return this.rowops(node, raw)
    if (name === 'matrix2d') return this.matrix2d(node, raw)
    if (name !== 'vectors') {
      this.issue(
        node,
        'unknown-widget',
        `widget '${name}' is not available yet`,
      )
      return ''
    }
    if (!raw || typeof raw !== 'object' || !raw.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    this.widgets.add('vectors')
    const cfg = normalizeConfig(raw)
    const c = cfg.c ?? [1, 1]
    const t = this.t
    const label = `${formula(c)} = (${
      readoutHtml(cfg, c)
        .replace(/<[^>]+>/g, '')
        .split('= ')[1] ?? ''
    }`
    let status = det(cfg) ? t.dragHint : t.parallel
    let statusClass = ''
    if (cfg.target) {
      const w = `w (${num(cfg.target[0])}, ${num(cfg.target[1])})`
      if (!targetOnSpan(cfg)) {
        status = fmt(t.offLine, { w })
        statusClass = ' is-off'
      } else if (reaches(cfg, c)) {
        status = fmt(t.reached, { f: `w = ${formula(c)}` })
        statusClass = ' is-ok'
      } else status = fmt(t.notYet, { w })
    }
    const slider = (k: number) =>
      `<div class="lx-slider"><label for="lx-${esc(cfg.id)}-c${k + 1}">c${k === 0 ? '₁' : '₂'}</label><input id="lx-${esc(cfg.id)}-c${k + 1}" type="range" min="${C_MIN}" max="${C_MAX}" step="${C_STEP}" value="${c[k]}"><output>${num(c[k])}</output></div>`
    return (
      `<lx-vectors class="lx-vectors" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg)}</script>` +
      `<div class="lx-vectors__head"><span class="lx-vectors__legend" dir="ltr"><span><i></i>u</span><span><i class="dash"></i>v</span><span><i class="acc"></i>${esc(t.result)}</span>${cfg.target ? '<span><i class="flag"></i>w</span>' : ''}</span></div>` +
      `<div class="lx-vectors__plane" dir="ltr">${renderVectorsSvg(cfg, c, label)}</div>` +
      `<div class="lx-vectors__sliders" dir="ltr" hidden>${slider(0)}${slider(1)}</div>` +
      `<div class="lx-vectors__foot"><div class="lx-readout" dir="ltr">${readoutHtml(cfg, c)}</div><p class="lx-status${statusClass}" aria-live="polite">${esc(status)}</p></div>` +
      `</lx-vectors>` +
      this.widgetCaption(raw)
    )
  }

  /** Optional `caption` under a scene (inline LMD; math allowed). */
  private widgetCaption(raw: Record<string, unknown>): string {
    const caption = typeof raw.caption === 'string' ? raw.caption.trim() : ''
    return caption
      ? `<p class="lx-widget-caption">${this.inline(caption)}</p>`
      : ''
  }

  private lines(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw || typeof raw !== 'object' || !raw.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    this.widgets.add('lines')
    const cfg = normalizeLines(raw)
    const t = this.t
    const [e1, e2] = cfg.eqs
    const r = solveLines(cfg.eqs)
    const status =
      r.kind === 'one'
        ? fmt(t.linesOne, { p: `(${num(r.x)}, ${num(r.y)})` })
        : r.kind === 'none'
          ? t.linesNone
          : t.linesMany
    const statusClass =
      r.kind === 'one' ? ' is-ok' : r.kind === 'none' ? ' is-off' : ''
    const slider = (
      k: 'a' | 'c',
      range: [number, number, number],
      value: number,
      label: string,
    ) =>
      `<div class="lx-slider"><label for="lx-${esc(cfg.id)}-${k}">${label}</label><input id="lx-${esc(cfg.id)}-${k}" data-k="${k}" type="range" min="${range[0]}" max="${range[1]}" step="${range[2]}" value="${value}"><output>${num(value)}</output></div>`
    return (
      `<lx-lines class="lx-vectors lx-lines" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg)}</script>` +
      `<div class="lx-vectors__plane" dir="ltr">${renderLinesSvg(cfg, `${eqText(e1)}; ${eqText(e2)}`)}</div>` +
      `<div class="lx-vectors__sliders" dir="ltr" hidden>${slider('a', A_RANGE, e2[0], 'a₂')}${slider('c', C_RANGE, e2[2], 'c₂')}</div>` +
      `<div class="lx-vectors__foot"><div class="lx-readout" dir="ltr"><span class="lx-l-key one"></span>${esc(eqText(e1))}&nbsp;&nbsp;<span class="lx-l-key two"></span>${esc(eqText(e2))}</div><p class="lx-status${statusClass}" aria-live="polite">${esc(status)}</p></div>` +
      `</lx-lines>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P3-09: static SVG figure, no script. */
  private diagram(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw || typeof raw !== 'object') {
      this.issue(node, 'yaml-error', 'diagram must be a mapping')
      return ''
    }
    const spec = normalizeDiagram(raw)
    if (!spec.items.length) {
      this.issue(node, 'diagram-empty', 'diagram needs items')
      return ''
    }
    const caption = typeof raw.caption === 'string' ? raw.caption : ''
    return (
      `<figure class="lx-diagram"${raw.id ? ` id="lx-${esc(String(raw.id))}"` : ''}>${renderDiagramSvg(spec)}` +
      (caption ? `<figcaption>${this.inline(caption)}</figcaption>` : '') +
      `</figure>`
    )
  }

  /** Learning v2 P5-01: a data chart, drawn as SVG at build time. */
  private chart(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw || typeof raw !== 'object') {
      this.issue(node, 'yaml-error', 'chart must be a mapping')
      return ''
    }
    const spec = normalizeChart(raw)
    if (!spec.series.length) {
      this.issue(node, 'chart-empty', 'chart needs series with numeric values')
      return ''
    }
    const caption = typeof raw.caption === 'string' ? raw.caption : ''
    return (
      `<figure class="lx-chart"${spec.id ? ` id="lx-${esc(spec.id)}"` : ''}>${renderChartSvg(spec)}` +
      (caption ? `<figcaption>${this.inline(caption)}</figcaption>` : '') +
      `</figure>`
    )
  }

  /** Learning v2 P3-08: a derivation shown one line at a time. */
  private derive(node: MdNode, raw: Record<string, unknown>): string {
    const steps = Array.isArray(raw?.steps)
      ? (raw.steps as Record<string, unknown>[]).filter(
          (s) => s && typeof s.tex === 'string',
        )
      : []
    if (!steps.length) {
      this.issue(node, 'derive-empty', 'derive needs steps with tex')
      return ''
    }
    this.widgets.add('derive')
    const t = this.t
    const items = steps
      .map(
        (s, i) =>
          `<li class="lx-derive__step" data-i="${i}"><div class="lx-derive__tex" dir="ltr">${renderTex(String(s.tex), true)}</div>` +
          (s.note
            ? `<p class="lx-derive__note">${this.inline(String(s.note))}</p>`
            : '') +
          `</li>`,
      )
      .join('')
    return (
      `<lx-derive class="lx-derive"${raw.id ? ` id="lx-${esc(String(raw.id))}"` : ''} data-loading="${esc(t.loading)}">` +
      `<ol class="lx-derive__steps">${items}</ol>` +
      `<div class="lx-derive__ctl" hidden><button type="button" class="lx-btn lx-btn--primary" data-next>${esc(t.deriveNext)}</button>` +
      `<button type="button" class="lx-btn" data-all>${esc(t.deriveAll)}</button>` +
      `<button type="button" class="lx-btn" data-restart>${esc(t.deriveRestart)}</button>` +
      `<span class="lx-derive__count" aria-live="polite"></span></div>` +
      `</lx-derive>`
    )
  }

  /** Learning v2 P3-04: exact row operations on a matrix. */
  private rowops(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    let m
    const ops: RowOp[] = []
    try {
      m = toMatrix(raw.matrix)
      for (const line of Array.isArray(raw.script) ? raw.script : [])
        ops.push(parseOp(String(line), m.length))
    } catch (err) {
      this.issue(node, 'widget-config', (err as Error).message)
      return ''
    }
    this.widgets.add('rowops')
    const t = this.t
    const augment = raw.augment === true
    const square = m.every((r) => r.length === m.length)
    const goal = ['ref', 'rref', 'det', 'none'].includes(String(raw.goal))
      ? String(raw.goal)
      : 'none'
    const cfg = {
      id: String(raw.id),
      matrix: m.map((r) => r.map(String)),
      goal,
      script: ops.length ? (raw.script as unknown[]).map(String) : [],
      trackDet: raw.track_det === true && square,
      augment,
      maxMoves: typeof raw.max_moves === 'number' ? raw.max_moves : 0,
    }
    // No-JS view: the start and, for a script, every step in order.
    let fallback = `<div class="lx-rowops__start">${matrixHtml(m, [], augment)}</div>`
    if (ops.length) {
      let cur = m
      fallback += `<ol class="lx-rowops__script">${ops
        .map((op) => {
          cur = applyRowOp(cur, op)
          return `<li><p class="lx-rowops__op" dir="ltr">${esc(opLabel(op))}</p>${matrixHtml(cur, changedRows(op), augment)}</li>`
        })
        .join('')}</ol>`
    }
    const det =
      goal === 'det' && square
        ? `<p class="lx-rowops__det" dir="ltr">${esc(fmt(t.rowDet, { d: String(determinant(m)) }))}</p>`
        : ''
    return (
      `<lx-rowops class="lx-rowops" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-rowops__static">${fallback}${det}</div>` +
      `</lx-rowops>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P3-05: a 2×2 matrix acting on the plane. */
  private matrix2d(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    this.widgets.add('matrix2d')
    const cfg = normalizeMatrix2d(raw)
    const t = this.t
    const alt =
      typeof raw.alt === 'string'
        ? raw.alt
        : typeof raw.caption === 'string'
          ? raw.caption.replace(/\$/g, '')
          : 'matrix'
    return (
      `<lx-matrix2d class="lx-m2" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-m2__plane" dir="ltr">${renderMatrix2dSvg(cfg, cfg.matrix, alt)}</div>` +
      `<div class="lx-m2__foot"><div class="lx-m2__readout">${m2Readout(cfg.matrix, cfg.show.includes('det'))}</div>` +
      `<p class="lx-status" aria-live="polite"></p></div>` +
      `</lx-matrix2d>` +
      this.widgetCaption(raw)
    )
  }

  private conceptmap(data: Record<string, unknown>): string {
    const nodes = Array.isArray(data?.nodes)
      ? (data.nodes as Record<string, unknown>[])
      : []
    const edges = Array.isArray(data?.edges) ? (data.edges as unknown[][]) : []
    const label = new Map(
      nodes.map((n) => [String(n.id), String(n.label ?? n.id)]),
    )
    return `<figure class="lx-conceptmap"><ul>${edges
      .map(
        (e) =>
          `<li>${this.inline(label.get(String(e[0])) ?? '')} <span aria-hidden="true">→</span> ${this.inline(label.get(String(e[1])) ?? '')}</li>`,
      )
      .join('')}</ul></figure>`
  }
}

/** Compile one lesson's LMD into steps (split at `##`) and an optional intro. */
export function compileLmd(source: string, ctx: LmdContext): LmdResult {
  const c = new Compiler(ctx)
  const tree = parser.parse(source ?? '') as MdNode
  const intro: MdNode[] = []
  const raw: { heading: MdNode; nodes: MdNode[] }[] = []
  for (const node of tree.children ?? []) {
    if (node.type === 'heading' && (node.depth === 2 || node.depth === 1))
      raw.push({ heading: node, nodes: [] })
    else if (raw.length) raw[raw.length - 1].nodes.push(node)
    else intro.push(node)
  }
  const steps = raw.map(({ heading, nodes }, i) => {
    const stage = nodes.filter(
      (n) => n.type === 'containerDirective' && n.name === 'stage',
    )
    const body = nodes.filter((n) => !stage.includes(n))
    const core = body.some(
      (n) =>
        !(
          n.type === 'containerDirective' &&
          (NON_CORE.has(n.name ?? '') || n.name === 'depth')
        ),
    )
    return {
      id: `step-${i + 1}`,
      title: plainText(heading.children),
      titleHtml: c.render(heading.children ?? []).replace(/^<p>|<\/p>$/g, ''),
      html: c.render(body),
      stageHtml: stage.length
        ? c.render(stage.flatMap((s) => s.children ?? []))
        : '',
      core,
    }
  })
  return {
    introHtml: intro.length ? c.render(intro) : '',
    steps,
    quizzes: c.quizzes,
    cards: c.cards,
    widgets: [...c.widgets],
    issues: c.issues,
  }
}

/** Short inline LMD (chapter summaries, glossary definitions). */
export function compileInlineLmd(source: string, ctx: LmdContext): string {
  const c = new Compiler(ctx)
  const tree = parser.parse(source ?? '') as MdNode
  return c.render(tree.children ?? [])
}
