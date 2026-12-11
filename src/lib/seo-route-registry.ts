/**
 * Static index path segments from ROUTE-REGISTRY.md.
 * Detail slugs are API-driven at build time and are not listed here.
 */

export const LOCALES = ['fa', 'en'] as const
export type SeoLocale = (typeof LOCALES)[number]

/** Route tail without locale prefix; empty string is home `/{locale}/`. */
export const LOCALE_INDEX_ROUTES = [
  '',
  'about',
  'atlas',
  'research',
  'publications',
  'projects',
  'blog',
  'education',
  'roadmaps',
  'gallery',
  'cv',
  'contact',
  'search',
  'books',
  'talks',
  'resources',
  'collections',
] as const

export type LocaleIndexRoute = (typeof LOCALE_INDEX_ROUTES)[number]
