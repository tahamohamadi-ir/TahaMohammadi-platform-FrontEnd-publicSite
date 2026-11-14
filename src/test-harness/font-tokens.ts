/**
 * PUBLIC-060 locale font token contract.
 * Design system v4: one family per locale (Inter / Vazirmatn). See src/styles/tokens.css.
 */
export const LOCALE_FONT_STACKS = {
  en: {
    display: {
      primary: 'Inter Variable',
      computedPattern: /Inter Variable/i,
    },
    body: {
      primary: 'Inter Variable',
      computedPattern: /Inter Variable/i,
    },
  },
  fa: {
    display: {
      primary: 'Vazirmatn Variable',
      computedPattern: /Vazirmatn Variable/i,
    },
    body: {
      primary: 'Vazirmatn Variable',
      computedPattern: /Vazirmatn Variable/i,
    },
  },
} as const

/** Representative routes for computed-style font probes (PUBLIC-060). */
export const FONT_COMPUTED_PROBE_ROUTES = [
  { id: 'home-en', path: '/en/', locale: 'en' as const, label: 'Home (EN)' },
  { id: 'home-fa', path: '/fa/', locale: 'fa' as const, label: 'Home (FA)' },
] as const

export type LocaleFontStack =
  (typeof LOCALE_FONT_STACKS)[keyof typeof LOCALE_FONT_STACKS]
export type FontComputedProbeRoute = (typeof FONT_COMPUTED_PROBE_ROUTES)[number]
