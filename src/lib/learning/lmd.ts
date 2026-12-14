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
import {
  defaults as plotDefaults,
  normalizePlot,
  renderPlotSvg,
  toParam,
  type Param,
} from '../../learning/widgets/plot-model'
import {
  normalizeScene,
  renderSceneSvg,
  sceneDefaults,
} from '../../learning/widgets/scene-model'
import {
  matmulHtml,
  normalizeMatmul,
  type MatmulConfig,
} from '../../learning/widgets/matmul-model'
import {
  bestLine,
  expansionHtml,
  normalizeCofactor,
  toFrac,
  zeros,
} from '../../learning/widgets/cofactor-model'
import {
  classify,
  normalizePlanes3d,
  planesAt,
  renderPlanes3dSvg,
  statusOf,
} from '../../learning/widgets/planes3d-model'
import {
  normalizeBrainmap,
  renderBrainmapSvg,
  slot as bmSlot,
} from '../../learning/widgets/brainmap-model'
import {
  BANDS,
  analyse,
  bandOf,
  initialState as signalState,
  normalizeSignal,
  renderSpectrumSvg,
  renderStackSvg,
  renderTimeSvg,
  signalStatus,
  FILTERS,
} from '../../learning/widgets/signal-model'
import {
  initialLif,
  normalizeLif,
  rheobase,
  renderCellSvg,
  renderFiSvg,
  renderLifSvg,
  simulate,
} from '../../learning/widgets/lif-model'
import {
  noiseLeft,
  normalizeErp,
  renderErpSvg,
  trials as erpTrials,
} from '../../learning/widgets/erp-model'
import { normalizeChart, renderChartSvg } from './chart'
import { parseLab } from '../../learning/gradient-lab'
import { introLab } from '../../learning/intro-lab'
import { spectralConfig } from '../../learning/spectral'
import {
  ExprError,
  evalExpr,
  exprVars,
  parseExpr,
  roundTo,
} from '../../learning/expr'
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
  plotPreviewSvg?: string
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
  plotPreviewSvg?: string
  private slots: string[] = []
  private inPredict = 0
  /** Page variables (tangle, plot and formula parameters) with build defaults. */
  readonly vars = new Map<string, number>()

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

  /** Number in the page's script, for build-time text. */
  localNum(n: number): string {
    return new Intl.NumberFormat(this.ctx.locale === 'fa' ? 'fa-IR' : 'en', {
      maximumFractionDigits: 4,
    }).format(n)
  }

  /** Declare a page variable with its build default; false on a bad name. */
  declareVar(node: MdNode, name: string, value: number): boolean {
    if (!/^[A-Za-z_]\w*$/.test(name) || ['pi', 'e', 'x'].includes(name)) {
      this.issue(node, 'tangle-name', `bad variable name '${name}'`)
      return false
    }
    if (this.vars.has(name) && this.vars.get(name) !== value)
      this.issue(
        node,
        'tangle-redefined',
        `variable '${name}' already has default ${this.vars.get(name)}`,
      )
    this.vars.set(name, value)
    return true
  }

  /** Learning v2 P3-03: `:num[2]{#k min=1 max=5 step=1}`, a draggable number. */
  private tangleNum(node: MdNode): MdNode {
    const a = node.attributes ?? {}
    const name = String(a.id ?? '')
    const value = Number(plainText(node.children).trim())
    const min = Number(a.min ?? NaN)
    const max = Number(a.max ?? NaN)
    const step = Number(a.step ?? 1)
    if (
      !name ||
      ![value, min, max, step].every(Number.isFinite) ||
      min >= max ||
      step <= 0 ||
      value < min ||
      value > max
    ) {
      this.issue(
        node,
        'tangle-config',
        ':num needs a number label, #name, min < max, step > 0 and min <= value <= max',
      )
      node.data = { hName: 'span' }
      return node
    }
    if (!this.declareVar(node, name, value)) {
      node.data = { hName: 'span' }
      return node
    }
    this.widgets.add('tangle')
    node.children = [{ type: 'text', value: this.localNum(value) }]
    node.data = {
      hName: 'lx-num',
      hProperties: {
        className: ['lx-num'],
        dataVar: name,
        dataMin: String(min),
        dataMax: String(max),
        dataStep: String(step),
        dataValue: String(value),
      },
    }
    return node
  }

  /** Learning v2 P3-03: `:out{e="k*k"}`, a value computed from page variables. */
  private tangleOut(node: MdNode): MdNode {
    const a = node.attributes ?? {}
    const src = String(a.e ?? '')
    const digits = Math.max(0, Math.min(6, Number(a.digits ?? 2) || 0))
    let value: number
    try {
      const e = parseExpr(src)
      const missing = [...exprVars(e)].filter((v) => !this.vars.has(v))
      if (missing.length)
        this.issue(
          node,
          'tangle-undefined',
          `:out uses ${missing.join(', ')} before it is defined`,
        )
      value = evalExpr(e, Object.fromEntries(this.vars))
    } catch (err) {
      this.issue(
        node,
        'tangle-expr',
        `:out expression: ${err instanceof ExprError ? err.message : 'invalid'}`,
      )
      node.data = { hName: 'span' }
      return node
    }
    this.widgets.add('tangle')
    node.children = [
      {
        type: 'text',
        value: Number.isFinite(value)
          ? this.localNum(roundTo(value, digits))
          : '…',
      },
    ]
    node.data = {
      hName: 'lx-out',
      hProperties: {
        className: ['lx-out'],
        dataE: src,
        dataDigits: String(digits),
      },
    }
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
      const glossary = this.ctx.glossary
      const entry =
        glossary && Object.hasOwn(glossary, id) ? glossary[id] : undefined
      if (glossary && !entry) {
        node.data = {
          hName: 'span',
          hProperties: { className: ['lx-term-missing'] },
        }
        return node
      }
      node.data = {
        hName: 'a',
        hProperties: {
          className: ['lx-term'],
          href: `${this.ctx.glossaryHref ?? ''}#${id}`,
          ...(entry ? { title: entry.definition.replace(/\$/g, '') } : {}),
        },
      }
    } else if (node.name === 'num') {
      return this.tangleNum(node)
    } else if (node.name === 'out') {
      return this.tangleOut(node)
    } else {
      // remark-directive reads any ':word' as a directive, so prose such as
      // "D:10", "F:R^n" or "41:2311–2330" arrives here. Show it as written
      // instead of dropping the colon and the word after it; report only
      // directive-shaped uses (with a [label] or {attributes}), which are
      // probably a misspelt directive.
      const attrs = Object.entries(node.attributes ?? {})
      const label = node.children ?? []
      const hasLabel = label.length > 0
      if (hasLabel || attrs.length > 0) {
        this.issue(
          node,
          'unknown-directive',
          `unknown inline ':${node.name}[...]'`,
        )
      }
      const text = (value: string): MdNode => ({ type: 'text', value })
      node.children = [
        text(`:${node.name}${hasLabel ? '[' : ''}`),
        ...label,
        ...(hasLabel ? [text(']')] : []),
        ...(attrs.length > 0
          ? [
              text(
                `{${attrs.map(([k, v]) => (v ? `${k}="${v}"` : k)).join(' ')}}`,
              ),
            ]
          : []),
      ]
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
        'pylab',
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
    const raw = data as Record<string, unknown>
    const enhance = (html: string) => {
      const kind = raw?.lab
      if (!html || kind === undefined) return this.slot(html)
      const config =
        typeof kind === 'object'
          ? (introLab(kind) ?? parseLab(kind) ?? spectralConfig(kind))
          : null
      if (config)
        return this.slot(
          `<lx-math-lab lang="${this.ctx.locale}" data-kind="${config.kind}" data-config="${esc(JSON.stringify(config))}">${html}</lx-math-lab>`,
        )
      if (kind !== 'attention' && kind !== 'dot' && kind !== 'softmax') {
        this.issue(
          node,
          'invalid-math-lab',
          'Invalid lab name, parameters or slider range',
        )
        return this.slot(html)
      }
      return this.slot(
        `<lx-math-lab lang="${this.ctx.locale}" data-kind="${kind}">${html}</lx-math-lab>`,
      )
    }
    if (lang === 'diagram') return enhance(this.diagram(node, raw))
    if (lang === 'chart') return enhance(this.chart(node, raw))
    if (lang === 'derive')
      return this.slot(this.derive(node, data as Record<string, unknown>))
    if (lang === 'pylab')
      return this.slot(this.pylab(node, data as Record<string, unknown>))
    if (lang === 'widget')
      return enhance(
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
    if (name === 'plot') return this.plot(node, raw)
    if (name === 'scene') return this.scene(node, raw)
    if (name === 'matmul') return this.matmul(node, raw)
    if (name === 'cofactor') return this.cofactor(node, raw)
    if (name === 'planes3d') return this.planes3d(node, raw)
    if (name === 'hotspot') return this.hotspot(node, raw)
    if (name === 'formula') return this.formulaLab(node, raw)
    if (name === 'brainmap') return this.brainmap(node, raw)
    if (name === 'signal') return this.signal(node, raw)
    if (name === 'lif') return this.lif(node, raw)
    if (name === 'erp') return this.erp(node, raw)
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
    const figure =
      `<figure class="lx-chart"${spec.id ? ` id="lx-${esc(spec.id)}"` : ''}>${renderChartSvg(spec)}` +
      (caption ? `<figcaption>${this.inline(caption)}</figcaption>` : '') +
      `</figure>`
    return figure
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

  /** Python a learner can run; readable as code and output without scripts. */
  private pylab(node: MdNode, raw: Record<string, unknown>): string {
    const text = (key: string) =>
      typeof raw?.[key] === 'string' ? (raw[key] as string) : ''
    const id = text('id')
    const title = text('title')
    const code = text('code')
    const output = text('output')
    if (!id || !title || !code || !output) {
      this.issue(
        node,
        'pylab-missing-field',
        'pylab needs id, title, code and output',
      )
      return ''
    }
    this.widgets.add('pylab')
    const t = this.t
    const timeout = Number.isInteger(raw.timeout) ? (raw.timeout as number) : 10
    const caption = text('caption')
    return (
      `<lx-pylab class="lx-pylab" id="lx-${esc(id)}" data-timeout="${timeout}">` +
      `<p class="lx-pylab__title">${this.inline(title)}</p>` +
      `<pre class="lx-pylab__code" dir="ltr"><code>${esc(code)}</code></pre>` +
      `<p class="lx-pylab__label">${esc(t.pylabExpected)}</p>` +
      `<pre class="lx-pylab__expected" dir="ltr">${esc(output)}</pre>` +
      (caption
        ? `<p class="lx-pylab__caption">${this.inline(caption)}</p>`
        : '') +
      `</lx-pylab>`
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

  /** Learning v2 P6-01: matrix product, row × column. */
  private matmul(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    let cfg: MatmulConfig
    try {
      cfg = normalizeMatmul(raw)
    } catch (err) {
      this.issue(node, 'widget-config', (err as Error).message)
      return ''
    }
    this.widgets.add('matmul')
    const t = this.t
    const [an, bn] = cfg.names
    const is2 = (m: string[][]) => m.length === 2 && m[0].length === 2
    let compose = ''
    if (raw.compose === true && is2(cfg.a) && is2(cfg.b)) {
      const toM2 = (m: string[][]) =>
        m.map((r) => r.map(Number)) as [[number, number], [number, number]]
      const a = toM2(cfg.a)
      const b = toM2(cfg.b)
      const ab = [
        [
          a[0][0] * b[0][0] + a[0][1] * b[1][0],
          a[0][0] * b[0][1] + a[0][1] * b[1][1],
        ],
        [
          a[1][0] * b[0][0] + a[1][1] * b[1][0],
          a[1][0] * b[0][1] + a[1][1] * b[1][1],
        ],
      ] as [[number, number], [number, number]]
      const plane = (m: [[number, number], [number, number]], label: string) =>
        `<figure><div class="lx-m2__plane">${renderMatrix2dSvg(
          normalizeMatrix2d({
            id: `${cfg.id}-${label}`,
            matrix: m,
            show: ['grid', 'unit-square', 'basis'],
          }),
          m,
          label,
        )}</div><figcaption dir="ltr">${esc(label)}</figcaption></figure>`
      compose =
        `<div class="lx-mm__compose">${plane(b, bn)}${plane(a, an)}${plane(ab, an + bn)}</div>` +
        `<p class="lx-mm__note">${esc(fmt(t.mmCompose, { a: an, b: bn, ab: an + bn }))}</p>`
    }
    return (
      `<lx-matmul class="lx-mm" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\u003c')}</script>` +
      matmulHtml(cfg) +
      `<p class="lx-status" aria-live="polite">${esc(cfg.fill ? t.mmFill : t.mmPick)}</p>` +
      compose +
      `</lx-matmul>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-02: cofactor expansion along a chosen row or column. */
  private cofactor(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    let cfg
    try {
      cfg = normalizeCofactor(raw)
    } catch (err) {
      this.issue(node, 'widget-config', (err as Error).message)
      return ''
    }
    this.widgets.add('cofactor')
    const t = this.t
    const m = toFrac(cfg.matrix)
    const best = bestLine(m)
    const button = (kind: 'r' | 'c', k: number) => {
      const z = zeros(m, { kind, k })
      const n1 = this.localNum(k + 1)
      const label =
        kind === 'r' ? fmt(t.cofRow, { n: n1 }) : fmt(t.cofCol, { n: n1 })
      const on = cfg.along.kind === kind && cfg.along.k === k
      return (
        `<button type="button" class="lx-btn${best.kind === kind && best.k === k ? ' is-best' : ''}" data-line="${kind}${k + 1}" aria-pressed="${on}">` +
        `${esc(label)}${z ? ` <span class="lx-label">${esc(fmt(t.cofZeros, { n: this.localNum(z) }))}</span>` : ''}</button>`
      )
    }
    const n = m.length
    const rows = Array.from({ length: n }, (_, k) => button('r', k)).join('')
    const cols = Array.from({ length: n }, (_, k) => button('c', k)).join('')
    return (
      `<lx-cofactor class="lx-cof" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\u003c')}</script>` +
      `<div class="lx-cof__pick" hidden><p>${esc(t.cofPick)}</p><div class="lx-cof__btns">${rows}</div><div class="lx-cof__btns">${cols}</div></div>` +
      `<div class="lx-cof__body" aria-live="polite">${expansionHtml(cfg, cfg.along, t as unknown as Record<string, string>, (n) => this.localNum(n))}</div>` +
      `</lx-cofactor>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-03: up to three planes in space, turned with two angles. */
  private planes3d(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizePlanes3d(raw, this.vars)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    this.widgets.add('planes3d')
    const t = this.t
    const vars = Object.fromEntries(this.vars)
    const st = statusOf(classify(planesAt(cfg, vars)))
    const status = fmt((t as unknown as Record<string, string>)[st.key], {
      p: st.p,
    })
    const legend = cfg.labels.length
      ? `<p class="lx-plot__legend">${cfg.labels
          .map(
            (l, i) =>
              `<span class="lx-c-${i + 1}"><i></i>${this.inline(l)}</span>`,
          )
          .join('')}</p>`
      : ''
    const slider = (
      k: 'yaw' | 'pitch',
      label: string,
      min: number,
      max: number,
    ) =>
      `<div class="lx-slider"><label for="lx-${esc(cfg.id)}-${k}">${esc(label)}</label>` +
      `<input id="lx-${esc(cfg.id)}-${k}" data-k="${k}" type="range" min="${min}" max="${max}" step="1" value="${cfg[k]}"><output>${cfg[k]}°</output></div>`
    return (
      `<lx-planes3d class="lx-p3" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify({ cfg, vars }).replace(/</g, '\u003c')}</script>` +
      `<div class="lx-p3__plane" dir="ltr">${renderPlanes3dSvg(cfg, vars, cfg)}</div>` +
      legend +
      `<div class="lx-p3__ctl" dir="ltr" hidden>${slider('yaw', t.p3Rotate, -180, 180)}${slider('pitch', t.p3Tilt, 0, 80)}</div>` +
      `<p class="lx-status" aria-live="polite" dir="auto">${esc(status)}</p>` +
      `</lx-planes3d>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-05: answer by tapping a region of an image or diagram. */
  private hotspot(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const id = String(raw.id)
    let figure: string
    if (raw.media !== undefined) {
      const media = this.ctx.media?.[String(raw.media)]
      if (!media) {
        this.issue(
          node,
          'media-missing',
          `media ${String(raw.media)} is not available`,
        )
        return ''
      }
      const alt =
        (typeof raw.alt === 'string' ? raw.alt : '') ||
        (this.ctx.locale === 'fa' ? media.altFa : media.altEn) ||
        media.alt ||
        ''
      figure = `<img src="${esc(media.url)}" alt="${esc(alt)}" loading="lazy" decoding="async">`
    } else if (raw.diagram && typeof raw.diagram === 'object') {
      const spec = normalizeDiagram(raw.diagram as Record<string, unknown>)
      if (!spec.items.length) {
        this.issue(node, 'diagram-empty', 'hotspot diagram needs items')
        return ''
      }
      figure = renderDiagramSvg(spec)
    } else {
      this.issue(node, 'widget-config', 'hotspot needs media or diagram')
      return ''
    }
    const regions: { id: string; points: string; label: string }[] = []
    for (const r of Array.isArray(raw.regions) ? raw.regions : []) {
      const o = (r ?? {}) as Record<string, unknown>
      let pts: number[][] = []
      if (Array.isArray(o.rect) && o.rect.length === 4) {
        const [x, y, w, h] = o.rect.map(Number)
        pts = [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ]
      } else if (Array.isArray(o.poly))
        pts = (o.poly as unknown[][]).map((p) => p.map(Number))
      if (
        !o.id ||
        pts.length < 3 ||
        pts.some(
          (p) =>
            p.length !== 2 ||
            p.some((v) => !Number.isFinite(v) || v < 0 || v > 100),
        )
      ) {
        this.issue(
          node,
          'widget-config',
          'each region needs id and rect [x,y,w,h] or poly, in percent 0..100',
        )
        return ''
      }
      regions.push({
        id: String(o.id),
        points: pts.map((p) => p.join(',')).join(' '),
        label: String(o.label ?? ''),
      })
    }
    const answer = (Array.isArray(raw.answer) ? raw.answer : [raw.answer]).map(
      String,
    )
    if (
      !regions.length ||
      !answer.every((a) => regions.some((r) => r.id === a))
    ) {
      this.issue(
        node,
        'widget-config',
        'hotspot needs regions and an answer that names one of them',
      )
      return ''
    }
    this.widgets.add('hotspot')
    const tags = Array.isArray(raw.tags) ? raw.tags.map(String) : []
    this.quizzes.push({
      id,
      type: 'hotspot',
      points: Number(raw.points ?? 1) || 1,
      tags,
    })
    const t = this.t
    const right = regions.filter((r) => answer.includes(r.id))
    const answerText =
      right
        .map((r) => r.label)
        .filter(Boolean)
        .join('، ') + (raw.explain ? ` ${String(raw.explain)}` : '')
    const cfg = { id, answer, tags }
    return (
      `<lx-hotspot class="lx-hs" id="lx-${esc(id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>` +
      (raw.prompt
        ? `<p class="lx-hs__prompt">${this.inline(String(raw.prompt))}</p>`
        : '') +
      `<div class="lx-hs__fig" dir="ltr">${figure}` +
      `<svg class="lx-hs__layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">` +
      regions
        .map(
          (r) =>
            `<polygon data-region="${esc(r.id)}" points="${r.points}"><title>${esc(r.label)}</title></polygon>`,
        )
        .join('') +
      `</svg></div>` +
      `<p class="lx-status" aria-live="polite"></p>` +
      `<details class="lx-hs__answer"><summary>${esc(t.hsAnswer)}</summary><p>${this.inline(answerText.trim() || answer.join(', '))}</p></details>` +
      `</lx-hotspot>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-07: a schematic brain atlas to explore or quiz on. */
  private brainmap(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizeBrainmap(raw)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    this.widgets.add('brainmap')
    const t = this.t
    const tags = Array.isArray(raw.tags) ? raw.tags.map(String) : []
    const quiz = cfg.mode === 'quiz'
    if (quiz)
      this.quizzes.push({
        id: cfg.id,
        type: 'brainmap',
        points: Number(raw.points ?? 1) || 1,
        tags,
      })
    const label = (id: string) => {
      const r = cfg.regions.find((x) => x.id === id)
      return r?.label || id
    }
    const data = {
      id: cfg.id,
      mode: cfg.mode,
      answers: cfg.questions.map((q) => q.answer),
      tags,
      flow: cfg.flow,
      measure: cfg.measure,
      model3d: cfg.model3d,
      labels: cfg.model3d
        ? Object.fromEntries(cfg.regions.map((r) => [r.id, r.label || r.id]))
        : undefined,
    }
    // Explore: every region with its note, as a list; JS turns the list into
    // a panel that shows the region tapped last.
    const notes = cfg.regions
      .filter((r) => r.note || cfg.view !== 'eeg1020')
      .map(
        (r) =>
          `<div class="lx-bm__note" data-note="${esc(r.id)}"><dt><i class="lx-bm__key lx-bm__r--${bmSlot(cfg.regions.indexOf(r))}"></i>${esc(r.label || r.id)}</dt>` +
          (r.note ? `<dd>${this.inline(r.note)}</dd>` : '') +
          `</div>`,
      )
      .join('')
    const body = quiz
      ? `<ol class="lx-bm__qs">${cfg.questions
          .map(
            (q, i) =>
              `<li data-q="${i}" value="${i + 1}"><p class="lx-bm__q">${this.inline(q.prompt)}</p>` +
              `<details class="lx-bm__answer"><summary>${esc(t.bmAnswer)}</summary><p>${esc(q.answer.map(label).join('، '))}</p></details></li>`,
          )
          .join('')}</ol>`
      : notes
        ? `<dl class="lx-bm__notes" aria-label="${esc(t.bmRegions)}">${notes}</dl>`
        : ''
    return (
      `<lx-brainmap class="lx-bm lx-bm--${cfg.mode}" id="lx-${esc(cfg.id)}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` +
      (raw.prompt
        ? `<p class="lx-bm__prompt">${this.inline(String(raw.prompt))}</p>`
        : '') +
      `<div class="lx-bm__fig" dir="ltr">${renderBrainmapSvg(cfg)}</div>` +
      `<p class="lx-status" aria-live="polite"></p>` +
      body +
      `</lx-brainmap>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-07: an EEG-like trace, its spectrum, filter and sampling. */
  private signal(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizeSignal(raw)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    this.widgets.add('signal')
    const t = this.t
    const st = signalState(cfg)
    const a = analyse(cfg, st)
    const id = esc(cfg.id)
    const bandNames = t.sgBands.split(',')
    const bandName = (b: string | null) =>
      b ? (bandNames[BANDS.findIndex((x) => x.id === b)] ?? b) : '–'
    const views =
      (cfg.view !== 'spectrum'
        ? `<figure class="lx-sg__view"><figcaption>${esc(t.sgSignal)}</figcaption><div class="lx-sg__time">${renderTimeSvg(cfg, st, a, { time: t.sgTime })}</div></figure>`
        : '') +
      (cfg.view !== 'time'
        ? `<figure class="lx-sg__view"><figcaption>${esc(t.sgSpectrum)}</figcaption><div class="lx-sg__spec">${renderSpectrumSvg(cfg, st, a, { freq: t.sgFreq })}</div></figure>`
        : '') +
      (cfg.stack
        ? `<figure class="lx-sg__view lx-sg__stackv"><figcaption>${esc(t.sgStack)}</figcaption><div class="lx-sg__stack">${renderStackSvg(cfg, st)}</div></figure>`
        : '')
    const comps =
      `<table class="lx-sg__comps"><caption>${esc(t.sgComps)}</caption>` +
      `<thead><tr><th></th><th>Hz</th><th>${esc(t.sgAmp)}</th><th>${esc(t.sgBand)}</th></tr></thead><tbody>` +
      cfg.comps
        .map(
          (c) =>
            `<tr><td>${c.label ? this.inline(c.label) : ''}</td><td>${esc(this.localNum(c.f))}</td><td>${esc(this.localNum(c.a))}</td><td>${esc(bandName(bandOf(c.f)))}</td></tr>`,
        )
        .join('') +
      `</tbody></table>`
    const sl = (
      key: string,
      label: string,
      min: number,
      max: number,
      step: number,
      value: number,
    ) =>
      `<div class="lx-slider"><label for="lx-${id}-${key}">${label}</label>` +
      `<input id="lx-${id}-${key}" data-k="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output>${esc(this.localNum(value))}</output></div>`
    const ctl: string[] = []
    const has = (c: string) => cfg.controls.includes(c as never)
    cfg.comps.forEach((c, k) => {
      const name = c.label ? esc(c.label) : `${this.localNum(c.f)} Hz`
      if (has('amps'))
        ctl.push(
          sl(
            `a${k}`,
            `${name} · ${esc(t.sgAmp)}`,
            0,
            c.a * 2 || 1,
            (c.a * 2 || 1) / 20,
            c.a,
          ),
        )
      if (has('freqs'))
        ctl.push(sl(`f${k}`, `${name} · Hz`, 0.5, cfg.fmax, 0.5, c.f))
    })
    if (has('noise'))
      ctl.push(
        sl(
          'noise',
          esc(t.sgNoise),
          0,
          Math.max(2, cfg.noise * 2),
          0.1,
          cfg.noise,
        ),
      )
    if (has('sampling') && cfg.sampling)
      ctl.push(
        sl(
          'fs',
          esc(t.sgSampling),
          2,
          Math.min(200, Math.max(60, cfg.sampling * 2)),
          1,
          cfg.sampling,
        ),
      )
    if (has('filter')) {
      const names = t.sgFilters.split(',')
      ctl.push(
        `<div class="lx-slider lx-sg__filter"><label for="lx-${id}-filter">${esc(t.sgFilter)}</label><select id="lx-${id}-filter" data-k="filter">` +
          FILTERS.map(
            (f, i) =>
              `<option value="${f}"${f === cfg.filter ? ' selected' : ''}>${esc(names[i] ?? f)}${
                f === 'lowpass' || f === 'highpass'
                  ? ` ${this.localNum(cfg.cutoff)} Hz`
                  : f === 'notch'
                    ? ` ${this.localNum(cfg.line)} Hz`
                    : ''
              }</option>`,
          ).join('') +
          `</select></div>`,
      )
    }
    if (has('artifacts') && cfg.artifacts.length) {
      const names = t.sgArtifactNames.split(',')
      ctl.push(
        `<fieldset class="lx-sg__arts"><legend>${esc(t.sgArtifacts)}</legend>` +
          cfg.artifacts
            .map(
              (x) =>
                `<label><input type="checkbox" data-art="${x}" checked> ${esc(names[['blink', 'line', 'muscle'].indexOf(x)] ?? x)}</label>`,
            )
            .join('') +
          `</fieldset>`,
      )
    }
    return (
      `<lx-signal class="lx-sg" id="lx-${id}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-sg__views" dir="ltr">${views}</div>` +
      (ctl.length
        ? `<div class="lx-params lx-sg__ctl" dir="ltr" hidden>${ctl.join('')}</div>`
        : '') +
      `<p class="lx-status" aria-live="polite">${esc(signalStatus(t, cfg, st, a, (v) => this.localNum(v)))}</p>` +
      comps +
      `</lx-signal>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-07: a leaky integrate-and-fire neuron. */
  private lif(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizeLif(raw)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    this.widgets.add('lif')
    const t = this.t
    const st = initialLif(cfg)
    const run = simulate(cfg, st)
    const id = esc(cfg.id)
    const labels = {
      time: t.lifTime,
      volt: t.lifVolt,
      current: t.lifCurrent,
      rate: t.lifRate,
    }
    const sl = (
      key: string,
      label: string,
      min: number,
      max: number,
      step: number,
      value: number,
    ) =>
      `<div class="lx-slider"><label for="lx-${id}-${key}">${esc(label)}</label>` +
      `<input id="lx-${id}-${key}" data-k="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output>${esc(this.localNum(value))}</output></div>`
    const [i0, i1] = cfg.range
    const ctl = cfg.controls
      .map((c) =>
        c === 'current'
          ? sl(
              'current',
              t.lifCurrent,
              i0,
              i1,
              Math.round(((i1 - i0) / 80) * 1000) / 1000,
              cfg.current,
            )
          : c === 'tau'
            ? sl('tau', t.lifTau, 2, Math.max(50, cfg.tau * 2), 1, cfg.tau)
            : c === 'threshold'
              ? sl('vth', t.lifThreshold, cfg.vrest + 2, -30, 1, cfg.vth)
              : sl(
                  'noise',
                  t.lifNoise,
                  0,
                  Math.max(4, cfg.noise * 2),
                  0.5,
                  cfg.noise,
                ),
      )
      .join('')
    return (
      `<lx-lif class="lx-lif" id="lx-${id}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-lif__cellwrap" dir="ltr">${renderCellSvg()}</div>` +
      `<div class="lx-lif__plane" dir="ltr">${renderLifSvg(cfg, st, run, labels)}</div>` +
      (cfg.fi
        ? `<div class="lx-lif__fiwrap" dir="ltr">${renderFiSvg(cfg, st, labels)}</div>`
        : '') +
      (ctl ? `<div class="lx-params" dir="ltr" hidden>${ctl}</div>` : '') +
      `<p class="lx-status" aria-live="polite">${esc(
        run.spikes.length
          ? fmt(t.lifSpikes, {
              n: this.localNum(run.spikes.length),
              r: this.localNum(run.rate),
            })
          : fmt(t.lifSilent, {
              v: this.localNum(Math.min(run.vinf, st.vth)),
              i: this.localNum(Math.round(rheobase(cfg, st) * 100) / 100),
            }),
      )}</p>` +
      `</lx-lif>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-07: averaging trials pulls an ERP out of the EEG. */
  private erp(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizeErp(raw)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    this.widgets.add('erp')
    const t = this.t
    const id = esc(cfg.id)
    const n = cfg.start
    return (
      `<lx-erp class="lx-erp" id="lx-${id}" data-loading="${esc(t.loading)}">` +
      `<script type="application/json">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-erp__plot" dir="ltr">${renderErpSvg(cfg, erpTrials(cfg), n, { time: t.erpTime })}</div>` +
      `<ul class="lx-erp__key"><li class="is-avg">${esc(t.erpAvg)}</li><li class="is-true">${esc(t.erpTrue)}</li><li class="is-trial">${esc(t.erpTrial)}</li></ul>` +
      `<div class="lx-params" dir="ltr" hidden><div class="lx-slider"><label for="lx-${id}-n">${esc(t.erpTrials)}</label>` +
      `<input id="lx-${id}-n" data-k="n" type="range" min="1" max="${cfg.trials}" step="1" value="${n}"><output>${esc(this.localNum(n))}</output></div></div>` +
      `<p class="lx-status" aria-live="polite">${esc(fmt(t.erpStatus, { n: this.localNum(n), p: this.localNum(noiseLeft(n)) }))}</p>` +
      `</lx-erp>` +
      this.widgetCaption(raw)
    )
  }

  /** Range sliders bound to page variables (plot and formula parameters). */
  private paramSliders(
    id: string,
    params: Record<string, Param>,
    labels: Record<string, string> = {},
  ): string {
    const items = Object.entries(params)
      .map(
        ([k, [min, max, step, def]]) =>
          `<div class="lx-slider"><label for="lx-${esc(id)}-p-${esc(k)}">${esc(labels[k] ?? k)}</label>` +
          `<input id="lx-${esc(id)}-p-${esc(k)}" data-var="${esc(k)}" type="range" min="${min}" max="${max}" step="${step}" value="${def}">` +
          `<output>${esc(this.localNum(def))}</output></div>`,
      )
      .join('')
    return items ? `<div class="lx-params" dir="ltr" hidden>${items}</div>` : ''
  }

  /** Learning v2 P6-08: an illustrated, animated SVG (see scene-model). */
  private scene(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizeScene(raw, this.vars)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    for (const [k, p] of Object.entries(cfg.params))
      this.declareVar(node, k, p[3])
    this.widgets.add('scene')
    const vars = sceneDefaults(cfg, this.vars)
    return (
      `<lx-scene class="lx-sc" id="lx-${esc(cfg.id)}" data-loading="${esc(this.t.loading)}">` +
      `<script type="application/json">${JSON.stringify({ cfg, vars }).replace(/</g, '\u003c')}</script>` +
      `<div class="lx-sc__stage" dir="ltr">${renderSceneSvg(cfg, vars)}</div>` +
      (cfg.time ? `<div class="lx-sc__bar"></div>` : '') +
      this.paramSliders(cfg.id, cfg.params, cfg.labels) +
      `</lx-scene>` +
      this.widgetCaption(raw)
    )
  }

  /** Learning v2 P6-04: functions of x with parameter sliders. */
  private plot(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id) {
      this.issue(node, 'widget-missing-id', 'widget needs an id')
      return ''
    }
    const { cfg, errors } = normalizePlot(raw, this.vars)
    if (errors.length) {
      errors.forEach((e) => this.issue(node, 'widget-config', e))
      return ''
    }
    for (const [k, p] of Object.entries(cfg.params))
      this.declareVar(node, k, p[3])
    this.widgets.add('plot')
    const vars = plotDefaults(cfg, this.vars)
    const svg = renderPlotSvg(cfg, vars)
    this.plotPreviewSvg ??= svg
    const legend = cfg.fns.some((f) => f.label)
      ? `<p class="lx-plot__legend">${cfg.fns
          .map(
            (f, i) =>
              `<span class="lx-c-${i + 1}"><i></i>${this.inline(f.label || `$y=${f.f}$`)}</span>`,
          )
          .join('')}</p>`
      : ''
    return (
      `<lx-plot class="lx-plot" id="lx-${esc(cfg.id)}" data-loading="${esc(this.t.loading)}">` +
      `<script type="application/json">${JSON.stringify({ cfg, vars }).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-plot__plane" dir="ltr">${svg}</div>` +
      legend +
      this.paramSliders(cfg.id, cfg.params) +
      `</lx-plot>` +
      this.widgetCaption(raw)
    )
  }

  /**
   * Learning v2 P6-04: formula lab. `\\var{a}` in `tex` shows the live value of a
   * page variable; `symbols` explain each symbol; `params` add sliders.
   */
  private formulaLab(node: MdNode, raw: Record<string, unknown>): string {
    if (!raw?.id || typeof raw.tex !== 'string') {
      this.issue(node, 'widget-config', 'formula needs id and tex')
      return ''
    }
    const id = String(raw.id)
    const params: Record<string, Param> = {}
    if (raw.params && typeof raw.params === 'object')
      for (const [k, v] of Object.entries(
        raw.params as Record<string, unknown>,
      )) {
        const p = toParam(v)
        if (!p) {
          this.issue(
            node,
            'widget-config',
            `param '${k}' must be [min, max, step, default]`,
          )
          return ''
        }
        params[k] = p
      }
    for (const [k, p] of Object.entries(params)) this.declareVar(node, k, p[3])
    const used: string[] = []
    let bad = ''
    const tex = raw.tex.replace(/\\var\{([A-Za-z_]\w*)\}/g, (_, v: string) => {
      if (!this.vars.has(v)) bad = v
      if (!used.includes(v)) used.push(v)
      return `\\htmlClass{lx-v lx-v-${v}}{${roundTo(this.vars.get(v) ?? 0, 2)}}`
    })
    if (bad) {
      this.issue(
        node,
        'tangle-undefined',
        `formula uses '${bad}' before it is defined`,
      )
      return ''
    }
    this.widgets.add('formula')
    const symbols = (Array.isArray(raw.symbols) ? raw.symbols : [])
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map(
        (x) =>
          `<li><span class="lx-formula__sym" dir="ltr">${renderTex(String(x.tex ?? ''), false)}</span>` +
          `<span class="lx-formula__text">${this.inline(String(x.text ?? ''))}</span></li>`,
      )
      .join('')
    return (
      `<lx-formula class="lx-formula" id="lx-${esc(id)}">` +
      `<script type="application/json">${JSON.stringify({ id, vars: used })}</script>` +
      `<div class="lx-formula__tex" dir="ltr">${renderTex(tex, true)}</div>` +
      (symbols ? `<ul class="lx-formula__syms">${symbols}</ul>` : '') +
      this.paramSliders(id, params) +
      `</lx-formula>` +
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

  /** Concept map (P6-05): nodes in layers by prerequisite depth; the script draws arrows. */
  private conceptmap(data: Record<string, unknown>): string {
    const nodes = Array.isArray(data?.nodes)
      ? (data.nodes as Record<string, unknown>[]).filter(
          (n) => n && n.id !== undefined,
        )
      : []
    const edges = (
      Array.isArray(data?.edges) ? (data.edges as unknown[][]) : []
    )
      .filter((e) => Array.isArray(e) && e.length >= 2)
      .map((e) => [
        String(e[0]),
        String(e[1]),
        e[2] === undefined ? '' : String(e[2]),
      ])
    const ids = nodes.map((n) => String(n.id))
    const label = new Map(
      nodes.map((n) => [String(n.id), String(n.label ?? n.id)]),
    )
    // Longest path from a source = layer (cycles are cut by a depth cap).
    const layer = new Map(ids.map((i) => [i, 0]))
    for (let pass = 0; pass < ids.length; pass++) {
      let changed = false
      for (const [a, b] of edges)
        if (
          layer.has(a) &&
          layer.has(b) &&
          layer.get(b)! < layer.get(a)! + 1 &&
          layer.get(a)! < ids.length
        ) {
          layer.set(b, layer.get(a)! + 1)
          changed = true
        }
      if (!changed) break
    }
    const rows: string[][] = []
    for (const i of ids) (rows[layer.get(i)!] ??= []).push(i)
    this.widgets.add('conceptmap')
    const list = edges
      .filter(([a, b]) => label.has(a) && label.has(b))
      .map(
        ([a, b, l]) =>
          `<li>${this.inline(label.get(a)!)} <span aria-hidden="true">→</span>${l ? ` <span class="lx-cm__rel">${this.inline(l)}</span>` : ''} ${this.inline(label.get(b)!)}</li>`,
      )
      .join('')
    return (
      `<lx-conceptmap class="lx-cm">` +
      `<script type="application/json">${JSON.stringify({ edges }).replace(/</g, '\\u003c')}</script>` +
      `<div class="lx-cm__layers">${rows
        .filter(Boolean)
        .map(
          (r) =>
            `<div class="lx-cm__layer">${r
              .map(
                (i) =>
                  `<span class="lx-cm__node" data-id="${esc(i)}">${this.inline(label.get(i)!)}</span>`,
              )
              .join('')}</div>`,
        )
        .join('')}</div>` +
      `<p class="lx-status lx-cm__hint" hidden>${esc(this.t.cmHint)}</p>` +
      `<ul class="lx-cm__list">${list}</ul>` +
      `</lx-conceptmap>`
    )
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
    plotPreviewSvg: c.plotPreviewSvg,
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
