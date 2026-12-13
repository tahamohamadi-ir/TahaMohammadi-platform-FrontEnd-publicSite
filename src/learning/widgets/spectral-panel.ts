import { project, solve, truncate, type Spectral } from '../spectral'
import type { Translate } from './math-lab-experiments'
const fmt = (x: number) =>
  Math.abs(x) < 1e-12 ? '0' : String(+x.toPrecision(5))
const accent = 'var(--accent)'
function line(
  x: number,
  y: number,
  u: number,
  v: number,
  stroke = 'currentColor',
  style = '',
) {
  return `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${stroke}" stroke-width="1.7" ${style}/>`
}
function cloud(r: ReturnType<typeof project>, angle: number) {
  const scale = 68 / Math.max(...r.centered.map(([x, y]) => Math.hypot(x, y)))
  const th = (angle * Math.PI) / 180
  const dx = 78 * Math.cos(th),
    dy = -78 * Math.sin(th)
  let g =
    line(16, 87, 284, 87, 'currentColor', 'opacity=".2"') +
    line(150, 6, 150, 168, 'currentColor', 'opacity=".2"') +
    line(150 - dx, 87 - dy, 150 + dx, 87 + dy, accent)
  r.centered.forEach(([x, y], i) => {
    const a = 150 + x * scale,
      b = 87 - y * scale,
      u = 150 + r.projected[i][0] * scale,
      v = 87 - r.projected[i][1] * scale
    g +=
      line(a, b, u, v, 'currentColor', 'stroke-dasharray="3 4"') +
      `<circle cx="${a}" cy="${b}" r="5" stroke="currentColor" fill="none" stroke-width="2"/><circle cx="${u}" cy="${v}" r="3.5" fill="${accent}"/>`
  })
  return g
}
function heatmap(a: number[][], b: number[][], k: number) {
  const scale = Math.max(...a.flat().map(Math.abs), ...b.flat().map(Math.abs))
  const h = Math.min(40, 132 / a.length)
  return [a, b]
    .map((matrix, i) => {
      const x = 12 + i * 155
      return (
        `<text x="${x + 60}" y="18" text-anchor="middle">${i ? 'A (' + k + ')' : 'A'}</text>` +
        matrix
          .map((r, j) =>
            r
              .map((v, l) => {
                const y = 30 + j * h,
                  left = x + l * 60
                return (
                  `<rect x="${left}" y="${y}" width="58" height="${h - 2}" rx="3" fill="${v >= 0 ? accent : 'currentColor'}" opacity="${0.07 + (0.33 * Math.abs(v)) / scale}"/>` +
                  (h >= 16
                    ? `<text x="${left + 29}" y="${y + h / 2 + 3}" text-anchor="middle">${Math.abs(v) < 1e-10 ? 0 : +v.toPrecision(3)}</text>`
                    : '')
                )
              })
              .join(''),
          )
          .join('')
      )
    })
    .join('')
}
function bars(values: number[], baseline: number[]) {
  return values
    .map((v, i) => {
      const y = 11 + 82 * i,
        m = Math.max(v, baseline[i], 1e-12)
      return (
        `<text x="12" y="${y + 9}">${i ? '‖Ax − b‖₂' : '‖x − x★‖₂'}</text>` +
        [baseline[i], v]
          .map(
            (n, j) =>
              `<rect x="12" y="${y + 19 + j * 23}" width="${(196 * n) / m}" height="12" rx="3" opacity="${j ? 1 : 0.4}" fill="${j ? accent : 'currentColor'}"/><text x="218" y="${y + 30 + j * 23}">${fmt(n)}</text>`,
          )
          .join('')
      )
    })
    .join('')
}
export function spectralPanel(panel: HTMLElement, c: Spectral, t: Translate) {
  const [lo, hi, step, start] = c.range
  const [title, label, action] = {
    pca: [
      t('چرخش محور تصویر', 'Rotate the projection axis'),
      t('زاویه', 'Angle'),
      t('چرخش محور', 'Rotate axis'),
    ],
    svd: [
      t('بازسازی با رتبهٔ کمتر', 'Low-rank reconstruction'),
      t('تعداد مؤلفه‌ها', 'Components'),
      t('رتبهٔ یک', 'Rank one'),
    ],
    tsvd: [
      t('خطای حل و باقیمانده', 'Solution error and residual'),
      t('آستانه', 'Cutoff'),
      t('آستانهٔ نمونه', 'Example cutoff'),
    ],
  }[c.kind]
  panel.classList.add('spectral-panel')
  panel.innerHTML = `<strong>${title}</strong><svg viewBox="0 0 300 174" aria-hidden="true"></svg>
 <div data-legend></div>
 <label>${label} <bdi dir="ltr" data-value></bdi>
 <input type="range" dir="ltr" min="${lo}" max="${hi}" step="${step}"></label>
 <div class="lab-controls"><button type="button" data-action>${action}</button><button type="button" data-reset>${t('بازنشانی', 'Reset')}</button></div>
 <div dir="ltr" data-values></div><div class="lab-result"><span></span> <output dir="ltr"></output></div>
 <div data-feedback></div>`
  const slider = panel.querySelector('input')!,
    svg = panel.querySelector('svg')!
  const set = (sel: string, x: string) => {
    panel.querySelector(sel)!.textContent = x
  }
  function update(x: number) {
    slider.value = String(x)
    set('[data-value]', fmt(x) + (c.kind === 'pca' ? '°' : ''))
    if (c.kind === 'pca') {
      const r = project(c.points, x)
      svg.innerHTML = cloud(r, x)
      set(
        '[data-legend]',
        t(
          'حلقه‌ها داده‌اند و نقطه‌های رنگی تصویر آن‌ها روی محور.',
          'Rings show samples. Colored dots show their projections.',
        ),
      )
      set('[data-values]', `θ = ${fmt(x)}° · PC₁ ≈ ${fmt(r.angle)}°`)
      set('.lab-result span', t('واریانس حفظ‌شده', 'Variance retained'))
      set('output', fmt(100 * r.fraction) + '%')
      set(
        '[data-feedback]',
        t(
          'محور را بچرخان و طول خط‌های عمود را مقایسه کن.',
          'Rotate the axis and compare the perpendicular distances.',
        ),
      )
    } else if (c.kind === 'svd') {
      const r = truncate(c.matrix, x)
      svg.innerHTML = heatmap(c.matrix, r.matrix, x)
      set(
        '[data-legend]',
        t(
          'ماتریس اصلی در چپ و بازسازی در راست است.',
          'Original on the left, reconstruction on the right.',
        ),
      )
      set('[data-values]', `σ₁ = ${fmt(r.sigma[0])} · σ₂ = ${fmt(r.sigma[1])}`)
      set('.lab-result span', t('خطای فروبنیوس', 'Frobenius error'))
      set('output', fmt(r.error))
      set(
        '[data-feedback]',
        r.error < 1e-10
          ? t(
              'بازسازی تا دقت محاسبه کامل است.',
              'Reconstruction is exact to numerical precision.',
            )
          : t(
              'خطا برابر نرم مقادیر منفرد حذف‌شده است.',
              'The error is the Euclidean norm of the discarded singular values.',
            ),
      )
    } else {
      const r = solve(c, x),
        full = solve(c, 0)
      svg.innerHTML = bars([r.error, r.residual], [full.error, full.residual])
      set(
        '[data-legend]',
        t(
          'در هر جفت، بالا حل کامل و پایین حل بریده است. مقیاس دو جفت مستقل است.',
          'Each pair has its own scale. Full solve above, truncated below.',
        ),
      )
      set(
        '[data-values]',
        `σ = (${c.sigma.join(', ')}) · xτ = (${fmt(r.x)}, ${fmt(r.y)})`,
      )
      set('.lab-result span', t('خطای بازسازی جواب', 'Solution error'))
      set('output', fmt(r.error))
      set(
        '[data-feedback]',
        t('تعداد جهت‌های باقی‌مانده', 'Retained directions') +
          ' (σ > τ) · ' +
          r.rank,
      )
    }
  }
  slider.oninput = () => update(slider.valueAsNumber)
  panel.querySelector<HTMLButtonElement>('[data-action]')!.onclick = () =>
    update(
      c.kind === 'pca'
        ? start === hi
          ? lo
          : hi
        : c.kind === 'svd'
          ? 1
          : c.cutoff,
    )
  panel.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = () =>
    update(start)
  update(start)
}
