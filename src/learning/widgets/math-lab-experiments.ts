import { binaryWeights, type IntroLab } from '../intro-lab'
export type Translate = (fa: string, en: string) => string

export function experiment(
  panel: HTMLElement,
  config: Exclude<IntroLab, { kind: 'attention' }>,
  t: Translate,
) {
  const dot = config.kind === 'dot'
  const [min, max, step, start] = config.range
  const shiftText = dot ? '' : t('انتقال', 'Shift') + ' +' + config.shift
  const fmt = (n: number) => String(+n.toPrecision(8))
  const title = dot
    ? t('ضرب داخلی در صفحهٔ حقیقی', 'Real dot product in 2D')
    : t('پایداری در برابر انتقال', 'Stability under a common shift')
  panel.innerHTML = `
 <strong>${title}</strong>
 <div dir="ltr" data-input></div>
 <label>${dot ? t('مؤلفهٔ دوم v', 'Second coordinate of v') : t('اختلاف لاجیت‌ها', 'Logit gap')} <bdi data-value></bdi>
 <input dir="ltr" type="range" min="${min}" max="${max}" step="${step}"></label>
 <div class="lab-controls">
 <button type="button" data-action>${dot ? t('عمود', 'Orthogonal') : shiftText}</button>
 <button type="button" data-zero>${dot ? t('جهت مخالف', 'Opposite') : t('برابر', 'Equal')}</button>
 <button type="button" data-reset>${t('بازنشانی', 'Reset')}</button></div>
 ${
   dot
     ? `<svg viewBox="-125 -95 250 190" role="img" aria-label="${t('بردارهای u و v', 'Vectors u and v')}">
 <path d="M-120 0H120 M0 -90V90" stroke="currentColor" opacity=".3"/>
 <path d="M0 0L0 0" stroke="var(--accent)" stroke-width="3"/>
 <text data-u fill="currentColor">u</text>
 <line x1="0" y1="0" stroke="currentColor" stroke-width="3" stroke-dasharray="6 3"/>
 <circle r="4" fill="currentColor"/><text data-vector fill="currentColor">v</text></svg>`
     : `<div class="lab-weights" dir="ltr"><label>p₁ <progress max="1"></progress><span></span></label><label>p₂ <progress max="1"></progress><span></span></label></div>`
 }
 <div dir="ltr" data-expression></div>
 <div class="lab-result" dir="ltr">${dot ? 'u · v' : 'p₁'} = <output></output></div>
 <div data-feedback></div>`
  const slider = panel.querySelector('input')!
  const write = (key: string, value: string) => {
    panel.querySelector(key)!.textContent = value
  }
  let shift = 0
  let vx = dot ? config.vx : 0
  let scale = 1
  if (dot) {
    const [u, v] = config.u
    scale =
      75 /
      Math.max(
        Math.abs(min),
        Math.abs(max),
        Math.abs(u),
        Math.abs(v),
        Math.abs(vx),
      )
    panel
      .querySelectorAll('path')[1]
      .setAttribute('d', `M0 0L${u * scale} ${-v * scale}`)
    const label = panel.querySelector('[data-u]')!
    label.setAttribute('x', String(u * scale - 12))
    label.setAttribute('y', String(-v * scale - 5))
  }
  function update(x: number) {
    slider.value = String(x)
    write('[data-value]', String(x))
    if (dot) {
      const [u, v] = config.u
      const result = u * vx + v * x
      write('[data-input]', `u = (${u}, ${v}), v = (${vx}, ${x})`)
      const point = panel.querySelector('circle')!
      const line = panel.querySelector('line')!
      const label = panel.querySelector('[data-vector]')!
      for (const [axis, n] of [
        ['x', vx * scale],
        ['y', -x * scale],
      ] as const) {
        line.setAttribute(axis + '2', String(n))
        point.setAttribute('c' + axis, String(n))
        label.setAttribute(axis, String(n + (axis === 'x' ? 14 : 4)))
      }
      write('[data-expression]', `${u} × (${vx}) + ${v} × (${x})`)
      write('output', fmt(result))
      write(
        '[data-feedback]',
        vx === 0 && x === 0
          ? t(
              'زاویهٔ بردار صفر تعریف نشده است.',
              'The zero vector has no defined angle.',
            )
          : result === 0
            ? t(
                'ضرب صفر است؛ دو بردار عمودند.',
                'Zero product: perpendicular vectors.',
              )
            : result > 0
              ? t(
                  'ضرب مثبت است؛ زاویه کمتر از ۹۰ درجه است.',
                  'Positive product: angle below 90°.',
                )
              : t(
                  'ضرب منفی است؛ زاویه بیش از ۹۰ درجه است.',
                  'Negative product: angle above 90°.',
                ),
      )
    } else {
      const a = x + config.base + shift,
        b = config.base + shift,
        m = Math.max(a, b)
      const ea = Math.exp(a - m),
        eb = Math.exp(b - m),
        [p] = binaryWeights(a, b)
      write('[data-input]', `z = (${fmt(a)}, ${fmt(b)}) · max = ${fmt(m)}`)
      write(
        '[data-expression]',
        `z − max = (${fmt(a - m)}, ${fmt(b - m)}) · LSE ≈ ${(m + Math.log(ea + eb)).toFixed(3)}`,
      )
      weights(panel, p)
      write('output', p.toFixed(5))
      write(
        '[data-feedback]',
        Math.exp(a) + Math.exp(b) === 0
          ? t(
              'هر دو نمایی در محاسبهٔ مستقیم به صفر گرد می‌شوند.',
              'Both direct exponentials round to zero.',
            )
          : Number.isFinite(Math.exp(a) + Math.exp(b))
            ? t(
                'انتقال مشترک احتمال‌ها را تغییر نمی‌دهد.',
                'A common shift leaves probabilities unchanged.',
              )
            : t(
                'نسخهٔ مستقیم سرریز می‌کند. با کم کردن بیشینه، احتمال‌ها ثابت می‌مانند.',
                'Direct exponentiation overflows. Subtracting the maximum preserves the probabilities.',
              ),
      )
    }
  }
  slider.oninput = () => update(slider.valueAsNumber)
  panel.querySelector<HTMLButtonElement>('[data-action]')!.onclick = () => {
    vx = dot ? config.vx : 0
    if (dot) vx = config.u[1]
    else shift = shift ? 0 : config.shift
    if (!dot)
      write(
        '[data-action]',
        shift ? t('حذف انتقال', 'Remove shift') : shiftText,
      )
    update(dot ? -config.u[0] : slider.valueAsNumber)
  }
  panel.querySelector<HTMLButtonElement>('[data-zero]')!.onclick = () => {
    if (dot) vx = -config.u[0]
    update(dot ? -config.u[1] : 0)
  }
  const reset = () => {
    vx = dot ? config.vx : 0
    shift = 0
    if (!dot) write('[data-action]', shiftText)
    update(start)
  }
  panel.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = reset
  reset()
}
export function weights(panel: HTMLElement, p: number) {
  panel.querySelectorAll('progress').forEach((el, i) => {
    const w = i === 0 ? p : 1 - p
    el.value = w
    el.nextElementSibling!.textContent = (w * 100).toFixed(1) + '%'
  })
}
