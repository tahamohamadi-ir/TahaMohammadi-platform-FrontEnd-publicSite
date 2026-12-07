/**
 * LMD registry (Learning v2 P2-01): every widget, fence, quiz type, box and
 * inline directive the site understands, with labels, a JSON Schema for
 * widget configs, a valid snippet and the fields an English twin may change.
 *
 * `npm run contracts:widgets` writes `contracts/lx-widgets.schema.json` from
 * this file. The backend validator and the admin editor read that contract,
 * so a new widget is added here once and appears everywhere.
 *
 * Pure data, no imports: Node loads this file directly (type stripping).
 */

export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json }

/**
 * A small JSON Schema subset. `x-ui` tells the admin form builder how to edit
 * a field: `matrix` (grid of cells), `vector` (one row), `list` (one text per
 * line), `expr` (an expression), `yaml` (free YAML for nested data).
 */
export interface Schema {
  type?: string | string[]
  description?: string
  enum?: Json[]
  items?: Schema
  properties?: Record<string, Schema>
  required?: string[]
  additionalProperties?: boolean | Schema
  minItems?: number
  maxItems?: number
  minimum?: number
  maximum?: number
  default?: Json
  'x-ui'?: 'matrix' | 'vector' | 'list' | 'expr' | 'yaml'
  'x-label'?: { fa: string; en: string }
}

export interface Label {
  fa: string
  en: string
}

export interface WidgetEntry {
  name: string
  status: 'ready' | 'planned'
  phase: number
  label: Label
  /** Custom element the site lazy-loads for it (Q2-01). */
  element: string | null
  schema: Schema
  translatable: string[]
  snippet: string
}

export interface FenceEntry {
  name: string
  label: Label
  element: string | null
  translatable: string[]
  snippet: string
}

export interface QuizEntry {
  name: string
  label: Label
  needsAnswer: boolean
  needsChoices: boolean
  snippet: string
}

export interface DirectiveEntry {
  name: string
  kind: 'container' | 'leaf' | 'text'
  label: Label
  element: string | null
  snippet: string
}

// ---------------------------------------------------------------- helpers

const L = (fa: string, en: string): Label => ({ fa, en })
const num: Schema = { type: 'number' }
const cell: Schema = { type: ['number', 'string'] }
const id: Schema = { type: 'string', description: 'unique in the lesson' }
const text = (fa: string, en: string): Schema => ({
  type: 'string',
  'x-label': L(fa, en),
})
const caption = text('زیرنویس', 'Caption')
const alt = text('متن جایگزین', 'Alt text')
const vec = (n?: number): Schema => ({
  type: 'array',
  items: cell,
  ...(n ? { minItems: n, maxItems: n } : {}),
  'x-ui': 'vector',
})
const matrix: Schema = {
  type: 'array',
  items: { type: 'array', items: cell },
  minItems: 1,
  'x-ui': 'matrix',
}
const yaml = (description: string): Schema => ({
  description,
  'x-ui': 'yaml',
})
const obj = (
  properties: Record<string, Schema>,
  required: string[] = ['id'],
): Schema => ({
  type: 'object',
  properties: { id, ...properties },
  required,
  additionalProperties: false,
})
const fence = (lang: string, body: string) =>
  '```' + lang + '\n' + body.trim() + '\n```\n'
const stage = (inner: string) => `:::stage\n${inner}:::\n`
const widget = (name: string, body: string) =>
  stage(fence(`widget ${name}`, body))

// ---------------------------------------------------------------- widgets

export const WIDGETS: WidgetEntry[] = [
  {
    name: 'vectors',
    status: 'ready',
    phase: 1,
    label: L('بردارها و ترکیب خطی', 'Vectors and combinations'),
    element: 'lx-vectors',
    schema: obj({
      u: vec(2),
      v: vec(2),
      c: vec(2),
      target: vec(2),
      lattice: { type: 'boolean' },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget('vectors', 'id: vec-new\nu: [2, 1]\nv: [-1, 2]\nc: [1, 1]'),
  },
  {
    name: 'lines',
    status: 'ready',
    phase: 1,
    label: L('دو خط و جواب دستگاه', 'Two lines and a system'),
    element: 'lx-lines',
    schema: obj({
      eqs: {
        type: 'array',
        items: vec(3),
        minItems: 1,
        maxItems: 3,
        'x-ui': 'matrix',
        description: 'rows [a, b, c] for ax + by = c',
      },
      edit: { type: 'boolean' },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget(
      'lines',
      'id: lines-new\neqs:\n  - [1, 1, 3]\n  - [1, -1, 1]',
    ),
  },
  {
    name: 'rowops',
    status: 'ready',
    phase: 3,
    label: L('عملیات سطری', 'Row operations'),
    element: 'lx-rowops',
    schema: obj({
      matrix,
      augment: { type: 'boolean' },
      goal: { enum: ['ref', 'rref', 'det', 'none'] },
      script: {
        type: 'array',
        items: { type: 'string' },
        'x-ui': 'list',
        description: 'swap i j · scale i k · add i j k',
      },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget(
      'rowops',
      'id: rowops-new\nmatrix: [[1, 2, 3], [2, 5, 8]]\naugment: true\ngoal: rref',
    ),
  },
  {
    name: 'matrix2d',
    status: 'ready',
    phase: 3,
    label: L('ماتریس به‌عنوان تبدیل صفحه', 'Matrix as a map of the plane'),
    element: 'lx-matrix2d',
    schema: obj({
      matrix: { ...matrix, minItems: 2, maxItems: 2 },
      editable: { type: 'boolean' },
      show: {
        type: 'array',
        items: { enum: ['grid', 'unit-square', 'basis', 'det', 'eigen'] },
        'x-ui': 'list',
      },
      presets: yaml('list of { label, matrix }'),
      goal: yaml('{ matrix, tol }'),
      caption,
      alt,
    }),
    translatable: ['caption', 'alt', 'presets'],
    snippet: widget(
      'matrix2d',
      'id: m2-new\nmatrix: [[2, 1], [0, 1]]\neditable: true\nshow: [grid, unit-square, basis, det]',
    ),
  },
  {
    name: 'matmul',
    status: 'ready',
    phase: 6,
    label: L('ضرب ماتریس‌ها', 'Matrix product'),
    element: 'lx-matmul',
    schema: obj({
      a: matrix,
      b: matrix,
      names: vec(2),
      fill: { type: 'boolean' },
      compose: { type: 'boolean' },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget(
      'matmul',
      'id: mm-new\na: [[1, 2], [3, 4]]\nb: [[0, 1], [1, 0]]',
    ),
  },
  {
    name: 'cofactor',
    status: 'ready',
    phase: 6,
    label: L('بسط کوفاکتوری', 'Cofactor expansion'),
    element: 'lx-cofactor',
    schema: obj({
      matrix,
      along: {
        enum: ['best', 'r1', 'r2', 'r3', 'r4', 'c1', 'c2', 'c3', 'c4'],
      },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget(
      'cofactor',
      'id: cof-new\nmatrix: [[1, 2, 0], [3, -1, 2], [0, 1, 4]]',
    ),
  },
  {
    name: 'planes3d',
    status: 'ready',
    phase: 6,
    label: L('سه صفحه در فضا', 'Three planes in space'),
    element: 'lx-planes3d',
    schema: obj({
      planes: {
        type: 'array',
        items: vec(4),
        minItems: 1,
        maxItems: 3,
        'x-ui': 'matrix',
        description: 'rows [a, b, c, d] for ax + by + cz = d',
      },
      box: num,
      yaw: num,
      pitch: num,
      labels: { type: 'array', items: { type: 'string' }, 'x-ui': 'list' },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt', 'labels'],
    snippet: widget(
      'planes3d',
      'id: p3-new\nplanes: [[1, 1, 1, 3], [1, -1, 0, 0], [0, 1, -1, 1]]',
    ),
  },
  {
    name: 'plot',
    status: 'ready',
    phase: 6,
    label: L('نمودار تابع', 'Function plot'),
    element: 'lx-plot',
    schema: obj({
      fns: yaml('1–4 functions of x: "a*x^2" or { f, label }'),
      params: yaml('name: [min, max, step, default]'),
      x: vec(2),
      y: vec(2),
      points: yaml('[x, y, label] rows; expressions allowed'),
      shade: yaml('{ fn, from, to }'),
      trace: yaml('{ fn, var }'),
      caption,
      alt,
    }),
    translatable: ['caption', 'alt', 'fns'],
    snippet: widget(
      'plot',
      'id: plot-new\nfns: ["a*x^2 + b"]\nparams: { a: [-2, 2, 0.5, 1], b: [-3, 3, 1, 0] }\nx: [-3, 3]',
    ),
  },
  {
    name: 'scene',
    status: 'ready',
    phase: 6,
    label: L('تصویر متحرک', 'Illustrated scene'),
    element: 'lx-scene',
    schema: obj({
      w: { type: 'number' },
      h: { type: 'number' },
      params: yaml('name: [min, max, step, default]'),
      labels: yaml('name: slider label'),
      time: yaml('true | { period: seconds, still: 0..1 }: a looping t'),
      items: yaml(
        'shapes: rect, circle, ellipse, line, poly, curve, text, g; numbers are expressions of the params, t and (curve) u',
      ),
      caption,
      alt,
    }),
    translatable: ['caption', 'alt', 'labels', 'items'],
    snippet: widget(
      'scene',
      'id: sc-new\nw: 400\nh: 200\nparams: { d: [1, 10, 1, 4] }\nlabels: { d: "distance" }\ntime: { period: 6 }\nitems:\n  - { circle: [200, 100, "10+d*6"], fill: 1 }',
    ),
  },
  {
    name: 'formula',
    status: 'ready',
    phase: 6,
    label: L('فرمول زنده', 'Live formula'),
    element: 'lx-formula',
    schema: obj(
      {
        tex: {
          type: 'string',
          'x-ui': 'expr',
          description: '\\var{a} shows a live value',
        },
        symbols: yaml('list of { tex, text }'),
      },
      ['id', 'tex'],
    ),
    translatable: ['symbols'],
    snippet:
      ":num[2]{#a min=0 max=5}\n\n```widget formula\nid: f-new\ntex: 'y = \\var{a}x'\n```\n",
  },
  {
    name: 'hotspot',
    status: 'ready',
    phase: 6,
    label: L('کلیک روی تصویر', 'Tap the picture'),
    element: 'lx-hotspot',
    schema: obj(
      {
        prompt: text('پرسش', 'Prompt'),
        media: { type: ['number', 'string'] },
        diagram: yaml('a diagram spec: { view, items }'),
        regions: yaml('list of { id, rect: [x, y, w, h] | poly, label } in %'),
        answer: { type: ['string', 'array'] },
        caption,
        alt,
      },
      ['id', 'regions', 'answer'],
    ),
    translatable: ['caption', 'alt', 'prompt', 'regions'],
    snippet: widget(
      'hotspot',
      'id: hs-new\nprompt: "Tap the tip of u"\ndiagram: { view: [0, 4, 0, 4], items: [{ vector: [3, 1], label: u }] }\nregions: [{ id: tip, rect: [65, 55, 20, 20], label: "tip" }]\nanswer: tip',
    ),
  },
  {
    name: 'brainmap',
    status: 'ready',
    phase: 7,
    label: L('نقشهٔ مغز', 'Brain map'),
    element: 'lx-brainmap',
    schema: obj({
      view: {
        enum: ['lateral', 'medial', 'eeg1020', 'eye', 'ear', 'pathway', 'deep'],
        description:
          'side view, midline cut, 10–20 electrode sites, eye section, ear section, visual pathway from below, or deep (lobes lifted off the inner structures)',
      },
      mode: { enum: ['explore', 'quiz'] },
      prompt: text('پرسش', 'Prompt'),
      regions: yaml(
        'list of atlas ids or { id, label, note }; label needed except for eeg1020',
      ),
      arrows: yaml('list of { from, to, label } between region ids'),
      questions: yaml('quiz mode: list of { prompt, answer: region id(s) }'),
      explode: {
        type: 'boolean',
        description:
          'a button pulls the parts apart (lateral, medial, eye, ear, deep)',
      },
      flow: {
        type: 'boolean',
        description: 'signals travel along the arrows and the pathway fibres',
      },
      measure: {
        type: 'boolean',
        description: 'eeg1020: the 10% / 20% measuring lines, animated',
      },
      model3d: {
        type: 'boolean',
        description:
          'deep: a button opens a 3D model of the lobes to turn and pull apart (loads only when asked)',
      },
      caption,
      alt,
    }),
    translatable: [
      'caption',
      'alt',
      'prompt',
      'regions',
      'arrows',
      'questions',
    ],
    snippet: widget(
      'brainmap',
      'id: bm-new\nview: lateral\nmode: quiz\nregions:\n  - { id: frontal, label: "Frontal lobe" }\n  - { id: occipital, label: "Occipital lobe" }\nquestions:\n  - { prompt: "Where is vision processed first?", answer: occipital }',
    ),
  },
  {
    name: 'signal',
    status: 'ready',
    phase: 7,
    label: L('سیگنال', 'Signal'),
    element: 'lx-signal',
    schema: obj(
      {
        components: yaml('1–6 sines: { f (Hz), a, phase, label }'),
        noise: num,
        duration: { type: 'number', description: 'seconds, 0.5–4' },
        view: { enum: ['time', 'spectrum', 'both'] },
        bands: { type: 'boolean' },
        sweep: {
          type: 'boolean',
          description: 'a cursor sweeps the trace like an EEG monitor',
        },
        stack: {
          type: 'boolean',
          description:
            'each sine on its own row above their sum, built up in turn',
        },
        filter: {
          enum: [
            'none',
            'delta',
            'theta',
            'alpha',
            'beta',
            'gamma',
            'notch',
            'lowpass',
            'highpass',
          ],
        },
        cutoff: {
          type: 'number',
          description: 'Hz, for lowpass and highpass',
        },
        line: { type: 'number', description: 'mains frequency, 50 or 60 Hz' },
        artifacts: {
          type: 'array',
          items: { enum: ['blink', 'line', 'muscle'] },
          'x-ui': 'list',
        },
        sampling: { type: 'number', description: 'sampling rate in Hz' },
        controls: {
          type: 'array',
          items: {
            enum: ['amps', 'freqs', 'noise', 'filter', 'artifacts', 'sampling'],
          },
          'x-ui': 'list',
        },
        fmax: num,
        caption,
        alt,
      },
      ['id', 'components'],
    ),
    translatable: ['caption', 'alt', 'components'],
    snippet: widget(
      'signal',
      'id: sig-new\ncomponents:\n  - { f: 10, a: 2, label: "alpha" }\n  - { f: 20, a: 1 }\nnoise: 0.3\nbands: true',
    ),
  },
  {
    name: 'lif',
    status: 'ready',
    phase: 7,
    label: L('نورون LIF', 'LIF neuron'),
    element: 'lx-lif',
    schema: obj({
      current: { type: 'number', description: 'input current (nA)' },
      range: vec(2),
      tau: { type: 'number', description: 'membrane time constant (ms)' },
      r: { type: 'number', description: 'resistance (MΩ)' },
      vrest: num,
      vth: num,
      vreset: num,
      refractory: { type: 'number', description: 'ms' },
      duration: { type: 'number', description: 'ms' },
      input: { enum: ['constant', 'step'] },
      noise: num,
      fi: { type: 'boolean' },
      controls: {
        type: 'array',
        items: { enum: ['current', 'tau', 'threshold', 'noise'] },
        'x-ui': 'list',
      },
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget('lif', 'id: lif-new\ncurrent: 2\nrange: [0, 4]\nfi: true'),
  },
  {
    name: 'erp',
    status: 'ready',
    phase: 7,
    label: L('میانگین‌گیری ERP', 'ERP averaging'),
    element: 'lx-erp',
    schema: obj({
      trials: { type: 'number', description: 'how many trials (2–400)' },
      noise: { type: 'number', description: 'ongoing EEG size (µV)' },
      start: {
        type: 'number',
        description: 'trials averaged in the static figure (default all)',
      },
      peaks: yaml(
        'list of { t (ms), a (µV), w (ms), label }; default P1, N1, P3',
      ),
      caption,
      alt,
    }),
    translatable: ['caption', 'alt'],
    snippet: widget('erp', 'id: erp-new\ntrials: 64\nnoise: 10'),
  },
  ...(
    [
      ['gridworld', L('دنیای شبکه‌ای', 'Grid world')],
      ['payoff', L('ماتریس بازده', 'Payoff matrix')],
      ['consensus', L('اجماع', 'Consensus')],
    ] as const
  ).map(([name, label]): WidgetEntry => ({
    name,
    status: 'planned',
    phase: 7,
    label,
    element: null,
    schema: { type: 'object', properties: { id } },
    translatable: ['caption', 'alt'],
    snippet: '',
  })),
]

// ---------------------------------------------------------------- fences

export const FENCES: FenceEntry[] = [
  {
    name: 'widget',
    label: L('ویجت', 'Widget'),
    element: null,
    translatable: [],
    snippet: '',
  },
  {
    name: 'quiz',
    label: L('پرسش', 'Quiz'),
    element: 'lx-quiz',
    translatable: [
      'prompt',
      'choices',
      'hint',
      'explain',
      'feedback',
      'labels',
      'items',
      'left',
      'right',
      'lines',
      'model',
    ],
    snippet: fence(
      'quiz',
      'id: q-new\ntype: mcq\nprompt: "?"\nchoices: ["A", "B", "C"]\nanswer: 0',
    ),
  },
  {
    name: 'cards',
    label: L('کارت‌های مرور', 'Review cards'),
    element: 'lx-cards',
    translatable: ['q', 'a'],
    snippet: fence('cards', '- id: c-new\n  kind: why\n  q: "?"\n  a: "…"'),
  },
  {
    name: 'conceptmap',
    label: L('نقشهٔ مفهومی', 'Concept map'),
    element: 'lx-conceptmap',
    translatable: ['nodes', 'edges'],
    snippet: fence(
      'conceptmap',
      'nodes:\n  - { id: a, label: "A" }\n  - { id: b, label: "B" }\nedges:\n  - [a, b]',
    ),
  },
  {
    name: 'diagram',
    label: L('شکل ایستا', 'Static figure'),
    element: null,
    translatable: ['caption', 'alt', 'items'],
    snippet: fence(
      'diagram',
      'id: g-new\nview: [-1, 4, -1, 4]\nitems:\n  - { grid: 1 }\n  - { axis: true }\n  - { vector: [3, 1], label: "u" }\nalt: "…"',
    ),
  },
  {
    name: 'derive',
    label: L('اشتقاق گام‌به‌گام', 'Step-by-step derivation'),
    element: 'lx-derive',
    translatable: ['steps'],
    snippet: fence(
      'derive',
      'id: d-new\nsteps:\n  - tex: "a = b"\n    note: "…"\n  - tex: "= c"\n    note: "…"',
    ),
  },
  {
    name: 'pylab',
    label: L('آزمایشگاه پایتون', 'Python lab'),
    element: 'lx-pylab',
    translatable: ['title', 'caption'],
    snippet: fence(
      'pylab',
      'id: py-new\ntitle: "…"\ncode: |\n  print(1 + 1)\noutput: |\n  2',
    ),
  },
  {
    name: 'chart',
    label: L('نمودار داده', 'Data chart'),
    element: null,
    translatable: ['caption', 'alt', 'x', 'series'],
    snippet: fence(
      'chart',
      'id: ch-new\nkind: bar\nx: ["A", "B", "C"]\nseries:\n  - { name: "data", values: [1, 3, 2] }\nalt: "…"',
    ),
  },
]

// ---------------------------------------------------------------- quizzes

const quiz = (body: string) => fence('quiz', body)

export const QUIZ_TYPES: QuizEntry[] = [
  {
    name: 'mcq',
    label: L('چندگزینه‌ای', 'Multiple choice'),
    needsAnswer: true,
    needsChoices: true,
    snippet: quiz(
      'id: q-mcq\ntype: mcq\nprompt: "?"\nchoices: ["A", "B"]\nanswer: 0',
    ),
  },
  {
    name: 'multi',
    label: L('چند جواب درست', 'Select all'),
    needsAnswer: true,
    needsChoices: true,
    snippet: quiz(
      'id: q-multi\ntype: multi\nprompt: "?"\nchoices: ["A", "B", "C"]\nanswer: [0, 2]',
    ),
  },
  {
    name: 'tf',
    label: L('درست / نادرست', 'True or false'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz('id: q-tf\ntype: tf\nprompt: "?"\nanswer: true'),
  },
  {
    name: 'numeric',
    label: L('عددی', 'Number'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-num\ntype: numeric\nprompt: "?"\nanswer: 4\ntol: 0.01',
    ),
  },
  {
    name: 'vector',
    label: L('بردار', 'Vector'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-vec\ntype: vector\nprompt: "?"\nlabels: ["x", "y"]\nanswer: [1, 2]',
    ),
  },
  {
    name: 'matrix',
    label: L('ماتریس', 'Matrix'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-mat\ntype: matrix\nprompt: "?"\nanswer: [[1, 0], [0, 1]]',
    ),
  },
  {
    name: 'order',
    label: L('مرتب‌سازی', 'Put in order'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-order\ntype: order\nprompt: "?"\nitems: ["first", "second", "third"]\nanswer: [0, 1, 2]',
    ),
  },
  {
    name: 'match',
    label: L('جورکردن', 'Match pairs'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-match\ntype: match\nprompt: "?"\nleft: ["a", "b"]\nright: ["1", "2"]\nanswer: [0, 1]',
    ),
  },
  {
    name: 'sort',
    label: L('دسته‌بندی', 'Sort into groups'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-sort\ntype: sort\nprompt: "?"\nitems: ["x", "y", "z"]\nbins: ["A", "B"]\nanswer: [0, 1, 0]',
    ),
  },
  {
    name: 'spot',
    label: L('پیدا کردن خطا', 'Spot the error'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-spot\ntype: spot\nprompt: "Which line is wrong?"\nlines: ["$a=b$", "$b=c$", "$a=d$"]\nanswer: 2',
    ),
  },
  {
    name: 'fill',
    label: L('جای خالی', 'Fill the blank'),
    needsAnswer: true,
    needsChoices: false,
    snippet: quiz(
      'id: q-fill\ntype: fill\nprompt: "?"\ntex: "x + \\\\square = 3"\nanswer: [2]',
    ),
  },
  {
    name: 'text',
    label: L('پاسخ نوشتنی', 'Written answer'),
    needsAnswer: false,
    needsChoices: false,
    snippet: quiz('id: q-text\ntype: text\nprompt: "?"\nmodel: "…"'),
  },
]

// ---------------------------------------------------------------- directives

const box = (name: string, title = '') =>
  `:::${name}${title ? `[${title}]` : ''}\n…\n:::\n`

export const DIRECTIVES: DirectiveEntry[] = [
  {
    name: 'intuition',
    kind: 'container',
    label: L('شهود', 'Intuition'),
    element: null,
    snippet: box('intuition'),
  },
  {
    name: 'definition',
    kind: 'container',
    label: L('تعریف', 'Definition'),
    element: null,
    snippet: box('definition', 'Definition'),
  },
  {
    name: 'theorem',
    kind: 'container',
    label: L('قضیه', 'Theorem'),
    element: null,
    snippet: box('theorem', 'Theorem'),
  },
  {
    name: 'proof',
    kind: 'container',
    label: L('اثبات', 'Proof'),
    element: null,
    snippet: box('proof'),
  },
  {
    name: 'example',
    kind: 'container',
    label: L('مثال با حل', 'Worked example'),
    element: null,
    snippet:
      '::::example[Example]\nQuestion.\n\n:::solution\n1. First step.\n2. Second step.\n:::\n::::\n',
  },
  {
    name: 'pitfall',
    kind: 'container',
    label: L('دام رایج', 'Pitfall'),
    element: null,
    snippet: box('pitfall'),
  },
  {
    name: 'note',
    kind: 'container',
    label: L('یادداشت', 'Note'),
    element: null,
    snippet: box('note'),
  },
  {
    name: 'summary',
    kind: 'container',
    label: L('جمع‌بندی', 'Summary'),
    element: null,
    snippet: ':::summary\n- \n- \n- \n:::\n',
  },
  {
    name: 'xray',
    kind: 'container',
    label: L('اشعهٔ ایکس', 'X-ray'),
    element: null,
    snippet: box('xray'),
  },
  {
    name: 'stage',
    kind: 'container',
    label: L('صحنه', 'Stage'),
    element: null,
    snippet: box('stage'),
  },
  {
    name: 'depth',
    kind: 'container',
    label: L('سطح‌های عمق', 'Depth tabs'),
    element: 'lx-depth',
    snippet:
      '::::depth\n:::level[Intuitive]\n…\n:::\n:::level[Precise]\n…\n:::\n::::\n',
  },
  {
    name: 'level',
    kind: 'container',
    label: L('سطح', 'Level'),
    element: null,
    snippet: box('level', 'Level'),
  },
  {
    name: 'exercise',
    kind: 'container',
    label: L('تمرین', 'Exercise'),
    element: null,
    snippet:
      '::::exercise[Exercise]\n' +
      fence('quiz', 'id: q-ex\ntype: numeric\nprompt: "?"\nanswer: 1') +
      '\n:::hint\n…\n:::\n\n:::solution\n…\n:::\n::::\n',
  },
  {
    name: 'hint',
    kind: 'container',
    label: L('راهنما', 'Hint'),
    element: null,
    snippet: box('hint'),
  },
  {
    name: 'solution',
    kind: 'container',
    label: L('حل', 'Solution'),
    element: null,
    snippet: box('solution'),
  },
  {
    name: 'feynman',
    kind: 'container',
    label: L('به زبان ساده', 'Feynman'),
    element: null,
    snippet: box('feynman'),
  },
  {
    name: 'predict',
    kind: 'container',
    label: L('پیش‌بینی کن', 'Predict'),
    element: 'lx-predict',
    snippet:
      '::::predict\n' +
      fence(
        'quiz',
        'id: q-predict\ntype: mcq\nprompt: "?"\nchoices: ["A", "B"]\nanswer: 0',
      ) +
      '\n:::reveal\n…\n:::\n::::\n',
  },
  {
    name: 'reveal',
    kind: 'container',
    label: L('نمایش جواب', 'Reveal'),
    element: null,
    snippet: box('reveal'),
  },
  {
    name: 'figure',
    kind: 'leaf',
    label: L('تصویر', 'Figure'),
    element: null,
    snippet: '::figure{media=1}\n',
  },
  {
    name: 'en',
    kind: 'text',
    label: L('اصطلاح انگلیسی', 'English term'),
    element: null,
    snippet: ':en[term]',
  },
  {
    name: 'term',
    kind: 'text',
    label: L('واژه‌نامه', 'Glossary term'),
    element: null,
    snippet: ':term[word]{slug=slug}',
  },
  {
    name: 'num',
    kind: 'text',
    label: L('عدد قابل کشیدن', 'Draggable number'),
    element: 'lx-num',
    snippet: ':num[3]{#k min=1 max=5 step=1}',
  },
  {
    name: 'out',
    kind: 'text',
    label: L('مقدار محاسبه‌شده', 'Computed value'),
    element: 'lx-out',
    snippet: ':out{e="k*k"}',
  },
]

/** The JSON contract the backend and the admin read. */
export function registryContract() {
  return {
    version: 1,
    widgets: WIDGETS,
    fences: FENCES,
    quizTypes: QUIZ_TYPES,
    directives: DIRECTIVES,
  }
}
