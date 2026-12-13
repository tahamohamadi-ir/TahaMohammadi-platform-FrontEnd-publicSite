import { introLab, attend, type IntroLab } from '../intro-lab'
import { experiment, weights, type Translate } from './math-lab-experiments'
import './math-lab.css'
import { parseLab } from '../gradient-lab'
import { gradientPanel } from './gradient-panel'
import { spectralConfig } from '../spectral'
import { spectralPanel } from './spectral-panel'

class MathLab extends HTMLElement {
  connectedCallback() {
    if (this.querySelector(':scope > .lab-panel')) return
    const fa = this.lang === 'fa'
    const t = (faLabel: string, en: string) => (fa ? faLabel : en)
    const panel = document.createElement('div')
    panel.className = 'lab-panel'
    const kind = this.dataset.kind
    const raw = this.dataset.config ? JSON.parse(this.dataset.config) : kind
    const config = introLab(raw)
    const spectral = spectralConfig(raw)
    if (spectral) spectralPanel(panel, spectral, t)
    else if (config?.kind === 'attention') attention(panel, t, fa, config)
    else if (config) experiment(panel, config, t)
    else {
      const gradient = parseLab(raw)
      if (!gradient || gradient.kind !== kind) return
      gradientPanel(panel, gradient, t)
    }
    const original = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = t('نمایش نمودار اصلی', 'Show original figure')
    original.append(summary, ...this.childNodes)
    this.append(panel, original)
  }
}
function attention(
  panel: HTMLElement,
  t: Translate,
  fa: boolean,
  c: Extract<IntroLab, { kind: 'attention' }>,
) {
  const [min, max, step, initial] = c.range
  const fmt = (n: number) => String(+n.toPrecision(6))
  const describe = (q: number) =>
    Math.abs(Math.abs(q) - Math.log(3)) < 1e-12
      ? q < 0
        ? '−ln 3'
        : 'ln 3'
      : fmt(q)
  const from = fmt(attend(c, initial, false).result),
    to = fmt(attend(c, initial, true).result)
  panel.innerHTML = `
 <strong>${t('از امتیاز تا خروجی', 'From scores to output')}</strong>
 <div dir="ltr">K = (${c.keys.join(', ')})ᵀ · V = <span data-v></span> · dₖ = 1</div>
 <label>${t('پرس‌وجو', 'Query')} <bdi dir="ltr">q = <span data-q></span></bdi>
 <input type="range" dir="ltr" min="${min}" max="${max}" step="${step}"></label>
 <div class="lab-controls">
 <button type="button" data-neg dir="ltr">${describe(-initial)}</button>
 <button type="button" data-zero>0</button>
 <button type="button" data-swap>${t('جابه‌جایی V', 'Swap V')}</button>
 <button type="button" data-reset>${t('بازنشانی', 'Reset')}</button></div>
 <div dir="ltr" data-scores></div>
 <div dir="ltr" class="lab-weights">
 <label>k₁ <progress max="1"></progress><span></span></label>
 <label>k₂ <progress max="1"></progress><span></span></label></div>
 <div dir="ltr" class="lab-result"><span data-eq></span> ≈ <output></output></div>
 <div data-feedback></div>
 <details><summary>${t('اگر q صفر شود چه پیش می‌آید؟', 'Predict the result for q = 0.')}</summary>${t('امتیازها برابرند و خروجی میانگین دو مقدار است.', 'Equal scores give the mean of both values.')} <bdi dir="ltr">${fmt(attend(c, 0, false).result)}</bdi></details>
 <details><summary>${t('تمرین؛ فقط V را جابه‌جا کن', 'Practice: swap only V')}</summary>${t('از حالت اولیه، وزن‌ها ثابت می‌مانند. خروجی پیش و پس از جابه‌جایی', 'From reset, the weights stay fixed. Output before and after the swap')} <bdi dir="ltr">${from} → ${to}</bdi></details>
 <a href="/${fa ? 'fa' : 'en'}/education/numerical-methods/lessons/stable-softmax-and-logsumexp/">${t('سافت‌مکس پایدار', 'Stable softmax')}</a>`
  const slider = panel.querySelector('input')!
  const set = (selector: string, value: string) => {
    panel.querySelector(selector)!.textContent = value
  }

  let swapped = false
  let query = initial
  function update(q: number) {
    query = q
    slider.value = String(q)
    const { a, b, p, q: other, first, second, result } = attend(c, q, swapped)
    const label = describe(q)
    slider.setAttribute('aria-valuetext', label)
    set('[data-q]', label)
    set('[data-v]', '(' + [first, second].join(', ') + ')ᵀ')
    set('[data-scores]', `softmax(${fmt(a)}, ${fmt(b)})`)
    weights(panel, p)
    set(
      '[data-eq]',
      `${p.toFixed(3)} × (${first}) + ${other.toFixed(3)} × (${second})`,
    )
    set('output', fmt(result))
    set(
      '[data-feedback]',
      a === b
        ? t(
            'وزن‌ها برابرند؛ خروجی میانگین دو مقدار است.',
            'Equal weights give the mean of both values.',
          )
        : swapped
          ? t(
              'با جابه‌جایی مقدارها وزن‌ها ثابت می‌مانند.',
              'Swapping values leaves the weights unchanged.',
            )
          : a > b
            ? t('وزن کلید اول بیشتر است.', 'The first key has more weight.')
            : t('وزن کلید دوم بیشتر است.', 'The second key has more weight.'),
    )
  }
  slider.oninput = () => update(slider.valueAsNumber)
  panel.querySelector<HTMLButtonElement>('[data-neg]')!.onclick = () =>
    update(-initial)
  panel.querySelector<HTMLButtonElement>('[data-zero]')!.onclick = () =>
    update(0)
  panel.querySelector<HTMLButtonElement>('[data-swap]')!.onclick = () => {
    swapped = !swapped
    update(query)
  }
  panel.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = () => {
    swapped = false
    update(initial)
  }
  update(initial)
}
if (!customElements.get('lx-math-lab'))
  customElements.define('lx-math-lab', MathLab)
