import { evaluateLab, type LabConfig } from '../gradient-lab'
import type { Translate } from './math-lab-experiments'
const fmt = (x: number) =>
  Math.abs(x) > 1e5 || (x !== 0 && Math.abs(x) < 0.0001)
    ? x.toExponential(2)
    : String(+x.toFixed(4))
const point = (x: number, y: number, color = 'var(--accent)') =>
  `<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`
const path = (d: string, color = 'currentColor') =>
  `<path d="${d}" stroke="${color}" fill="none" stroke-width="1.8"/>`
export function gradientPanel(panel: HTMLElement, c: LabConfig, t: Translate) {
  const [min, max, step, start] = c.range
  const [title, label] = {
    descent: [
      t('مسیر نزول گرادیان', 'Gradient descent path'),
      t('اندازهٔ گام', 'Step size') + ' α',
    ],
    jacobian: [
      t('نوک بازو و تقریب خطی', 'Arm tip and tangent'),
      t('زاویه به رادیان', 'Angle in radians') + ' θ',
    ],
    backprop: [
      t('مسیر بازگشت گرادیان', 'Gradient flow'),
      t('ورودی', 'Input') + ' x₁',
    ],
    chain: [
      t('یک گام آموزش شبکه', 'One training step'),
      t('نرخ یادگیری', 'Learning rate') + ' η',
    ],
  }[c.kind]
  panel.classList.add('gradient-panel')
  panel.innerHTML = `<strong>${title}</strong>
 <div dir="ltr" data-formula></div>
 <svg viewBox="0 0 300 138" aria-hidden="true"></svg>
 <label>${label} <bdi dir="ltr" data-value></bdi>
 <input type="range" dir="ltr" min="${min}" max="${max}" step="${step}"></label>
 <div class="lab-controls"><button type="button" data-action>${t('حداکثر', 'Maximum')} <bdi>${max}</bdi></button>
 <button type="button" data-min>${t('حداقل', 'Minimum')} <bdi>${min}</bdi></button>
 <button type="button" data-reset>${t('بازنشانی', 'Reset')}</button></div>
 <div dir="ltr" data-lines></div><div class="lab-result" dir="ltr"><span></span> <output></output></div><div data-feedback></div>`
  const slider = panel.querySelector('input')!
  const set = (sel: string, x: string) => {
    panel.querySelector(sel)!.textContent = x
  }
  const svg = panel.querySelector('svg')!
  function draw(x: number) {
    slider.value = String(x)
    set('[data-value]', fmt(x))
    const { values: v, result } = evaluateLab(c, x)
    let formula = '',
      lines = '',
      feedback = '',
      graphic = '',
      answer = ''
    switch (c.kind) {
      case 'descent': {
        const k = c.curvature,
          m = c.center
        formula = `f(x) = ${fmt(k / 2)}(x − (${m}))² · x₀ = ${c.initial}`
        const radius = Math.max(0.01, ...v.map((z) => Math.abs(z - m)))
        const coords = (z: number) => `${150 + 132 * z} ${124 - 110 * z * z}`
        graphic =
          path('M18 14 Q150 234 282 14') +
          path(
            v
              .map((z, i) => (i ? 'L' : 'M') + coords((z - m) / radius))
              .join(' '),
            'var(--accent)',
          )
        v.forEach((z, i) => {
          const a = (z - m) / radius
          graphic += point(
            150 + 132 * a,
            124 - 110 * a * a,
            i === 0 ? 'currentColor' : 'var(--accent)',
          )
        })
        lines = `x₁ = ${fmt(v[1])} · x${c.steps} = ${fmt(v[c.steps])}\nα* = 2/L ≈ ${fmt(2 / k)}`
        answer = `f(x${c.steps}) ≈`
        feedback =
          c.initial === m
            ? t('از کمینه شروع کرده‌ایم.', 'Already at the minimum.')
            : x === 0
              ? t('اندازهٔ گام صفر است.', 'Zero step: no movement.')
              : x * k > 2
                ? t(
                    'فاصله از کمینه بیشتر می‌شود.',
                    'Distance from the minimum grows.',
                  )
                : x * k === 2
                  ? t(
                      'فاصله ثابت است و جهت تغییر می‌کند.',
                      'The distance stays constant as the sign flips.',
                    )
                  : t(
                      'فاصله از کمینه کاهش می‌یابد.',
                      'Distance from the minimum decreases.',
                    )
        break
      }
      case 'jacobian': {
        const r = c.radius
        formula = `F(θ) = ${r}(cos θ, sin θ) · J(0) = (0, ${r})ᵀ`
        const scale = 53 / Math.max(0.15, Math.abs(min), Math.abs(max))
        const pt = (a: number) => [
          193 + scale * (Math.cos(a) - 1),
          69 - scale * Math.sin(a),
        ]
        graphic =
          path('M193 8V130') +
          path(
            Array.from(
              { length: 81 },
              (_, i) =>
                (i ? 'L' : 'M') + pt(min + ((max - min) * i) / 80).join(' '),
            ).join(' '),
            'var(--accent)',
          )
        const [u, w] = pt(x)
        graphic +=
          path(`M${u} ${w}L193 ${69 - scale * x}`) +
          point(193, 69 - scale * x, 'currentColor') +
          point(u, w)
        lines = `F = (${fmt(v[0])}, ${fmt(v[1])})\nF linear = (${fmt(v[2])}, ${fmt(v[3])})`
        answer = '‖F − F linear‖ ≈'
        feedback = t(
          'منحنی رنگی مسیر دقیق است. خط عمودی مماس در صفر است.',
          'The colored arc is the true path. The vertical line is its tangent at zero.',
        )
        break
      }
      case 'backprop':
        formula = `M = [${c.matrix.slice(0, 2).join(', ')}; ${c.matrix.slice(2).join(', ')}] · x = (${fmt(x)}, ${c.x2})`
        graphic = flow(
          ['z = Mx', '∇z = 2z', '∇x = Mᵀ∇z'],
          [0, 2, 4].map((i) =>
            v
              .slice(i, i + 2)
              .map(fmt)
              .join(', '),
          ),
        )
        lines = `∇z L = (${v.slice(2, 4).map(fmt).join(', ')})\n∇x L = (${v.slice(4).map(fmt).join(', ')})`
        answer = 'L = zᵀz ='
        feedback = t(
          'هر ستون M سهم یک ورودی را از هر دو خروجی جمع می‌کند.',
          'Each column of M combines both output contributions for one input.',
        )
        break
      case 'chain':
        formula = `ŷ = v σ(wx + b) · x = ${c.x}, y = ${c.y}`
        graphic = flow(
          ['w', 'b', 'v'],
          [c.w, c.b, c.v].map((z, i) => fmt(z) + ' → ' + fmt(v[i + 4])),
        )
        lines = `∇L = (${v.slice(1, 4).map(fmt).join(', ')})\nL₀ = ${fmt(v[0])}`
        answer = 'L₁ ≈'
        feedback = t(
          'گرادیان‌ها در نقطهٔ شروع محاسبه می‌شوند. هر سه پارامتر با هم تغییر می‌کنند.',
          'Gradients are computed at the start. All three parameters update together.',
        )
    }
    svg.innerHTML = graphic
    set('[data-formula]', formula)
    set('[data-lines]', lines)
    set('.lab-result span', answer)
    set('output', fmt(result))
    set('[data-feedback]', feedback)
  }
  slider.oninput = () => draw(slider.valueAsNumber)
  for (const [key, value] of [
    ['reset', start],
    ['min', min],
    ['action', max],
  ] as const)
    panel.querySelector<HTMLButtonElement>('[data-' + key + ']')!.onclick =
      () => draw(value)
  draw(start)
}
function flow(labels: string[], values: string[]) {
  return labels
    .map(
      (label, i) =>
        `<g transform="translate(0 ${i * 46})"><rect x="4" y="3" rx="8" width="292" height="38" fill="var(--accent)" opacity=".10"/><text x="16" y="27" fill="currentColor">${label}</text><text x="283" y="27" text-anchor="end" fill="currentColor">${values[i]}</text></g>`,
    )
    .join('')
}
