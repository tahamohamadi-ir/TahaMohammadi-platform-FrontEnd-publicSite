/** Primary navigation — paths from ROUTE-REGISTRY; labels from seed route_copy titles. */

export type Locale = 'en' | 'fa'

/** Approved structural role line for the language gateway (design authority). */
export const GATEWAY_ROLE_LINE = 'Researcher · Engineer · Designer'

export interface NavItem {
  slug: string
  pathSegment: string
  label: Record<Locale, string>
}

/** Footer resource links — structural navigation, not CMS records. */
export const footerResourceNav: NavItem[] = [
  {
    slug: 'cv',
    pathSegment: 'cv',
    label: { en: 'Academic CV', fa: 'رزومه آکادمیک' },
  },
  {
    slug: 'publications',
    pathSegment: 'publications',
    label: { en: 'Publications', fa: 'انتشارات' },
  },
  {
    slug: 'teaching',
    pathSegment: 'education',
    label: { en: 'Education', fa: 'آموزش' },
  },
]

export const primaryNav: NavItem[] = [
  { slug: 'about', pathSegment: 'about', label: { en: 'About', fa: 'درباره' } },
  {
    slug: 'research',
    pathSegment: 'research',
    label: { en: 'Research', fa: 'پژوهش' },
  },
  {
    slug: 'projects',
    pathSegment: 'projects',
    label: { en: 'Projects', fa: 'پروژه‌ها' },
  },
  {
    slug: 'creative',
    pathSegment: 'gallery',
    label: { en: 'Gallery', fa: 'گالری' },
  },
  {
    slug: 'writing',
    pathSegment: 'blog',
    label: { en: 'Blog', fa: 'وبلاگ' },
  },
  {
    slug: 'teaching',
    pathSegment: 'education',
    label: { en: 'Education', fa: 'آموزش' },
  },
  {
    slug: 'roadmaps',
    pathSegment: 'roadmaps',
    label: { en: 'Roadmaps', fa: 'نقشهٔ راه' },
  },
]

/** The roadmaps item (ROADMAP-V1), also added to a CMS-managed menu that lacks it. */
export const roadmapsNavItem = primaryNav.find((i) => i.slug === 'roadmaps')!

/**
 * A CMS-managed menu predates roadmaps: add the item right after Education
 * (or at the end) unless the owner already lists it.
 */
export function withRoadmapsLink<
  T extends { href: string; label: string; active: boolean },
>(
  items: T[],
  locale: Locale,
  currentPath: string,
): (T | { href: string; label: string; active: boolean })[] {
  if (!items.length) return items
  const href = localePath(locale, roadmapsNavItem.pathSegment)
  if (items.some((i) => i.href.replace(/\/?$/, '/') === href)) return items
  const link = {
    href,
    label: roadmapsNavItem.label[locale],
    active: isNavActive(currentPath, locale, roadmapsNavItem.pathSegment),
  }
  const at = items.findIndex((i) => /\/education\/?$/.test(i.href))
  const out: (T | typeof link)[] = [...items]
  out.splice(at >= 0 ? at + 1 : out.length, 0, link)
  return out
}

export function localePath(locale: Locale, pathSegment = ''): string {
  if (!pathSegment || pathSegment === 'home') return `/${locale}/`
  return `/${locale}/${pathSegment}/`
}

export function alternateLocale(locale: Locale): Locale {
  return locale === 'en' ? 'fa' : 'en'
}

export function localeDisplayCode(locale: Locale): 'EN' | 'FA' {
  return locale === 'en' ? 'EN' : 'FA'
}

export function buildLanguageToggleHref(
  currentLocale: Locale,
  pathSegment: string,
  alternateAvailable: boolean,
): string | undefined {
  if (!alternateAvailable) return undefined
  return localePath(alternateLocale(currentLocale), pathSegment)
}

export function isNavActive(
  pathname: string,
  locale: Locale,
  pathSegment: string,
): boolean {
  const base = localePath(locale, pathSegment)
  return pathname === base || pathname.startsWith(`${base}`)
}

/** Shell chrome copy — aligned with owner-content-seed-v1 route_copy and availability drafts. */
export const shellCopy = {
  skipLink: {
    en: 'Skip to main content',
    fa: 'رفتن به محتوای اصلی',
  },
  /** Structural fallback aria-label for the header's home link when the CMS
   * brand name is unpublished — generic chrome, not owner identity, so it
   * is exempt from the fail-closed rule the same way menuToggle/search are. */
  homeLink: { en: 'Home', fa: 'خانه' },
  mainMenu: { en: 'Main menu', fa: 'منوی اصلی' },
  menuToggle: { en: 'Menu', fa: 'منو' },
  localeSwitch: { en: 'Language', fa: 'زبان' },
  localeUnavailable: {
    en: 'Persian version not available for this page',
    fa: 'نسخهٔ انگلیسی برای این صفحه در دسترس نیست',
  },
  footerCta: {
    en: 'Open to funded PhD and research opportunities for 2027 in Human-Centered AI, Human-AI Interaction, trustworthy AI, visual analytics, intelligent data systems, and digital health.',
    fa: 'برای فرصت‌های پژوهشی و دکترای دارای تأمین مالی در سال ۲۰۲۷ در حوزه‌های هوش مصنوعی انسان‌محور، تعامل انسان و هوش مصنوعی، هوش مصنوعی قابل‌اعتماد، تحلیل بصری، سامانه‌های هوشمند داده و سلامت دیجیتال آماده گفت‌وگو و همکاری هستم.',
  },
  footerExplore: { en: 'Explore', fa: 'بخش‌ها' },
  footerResources: { en: 'Resources', fa: 'منابع' },
  footerConnect: { en: 'Connect', fa: 'ارتباط' },
  footerSocialGithub: { en: 'GitHub', fa: 'گیت‌هاب' },
  footerSocialLinkedin: { en: 'LinkedIn', fa: 'لینکدین' },
  footerSocialEmail: { en: 'Email', fa: 'ایمیل' },
  footerContactEmailPlaceholder: {
    en: 'Email — pending CMS publication',
    fa: 'ایمیل — منتظر انتشار CMS',
  },
  footerContactLocationPlaceholder: {
    en: 'Location — pending CMS publication',
    fa: 'موقعیت — منتظر انتشار CMS',
  },
  footerLocation: { en: 'Location', fa: 'موقعیت' },
  footerSocialPendingNote: {
    en: 'Social links pending CMS publication',
    fa: 'پیوندهای اجتماعی منتظر انتشار CMS',
  },
  contact: { en: 'Contact', fa: 'تماس' },
  cv: { en: 'CV', fa: 'رزومه' },
  brandName: { en: 'Taha Mohammadi', fa: 'طه محمدی' },
  search: { en: 'Search', fa: 'جستجو' },
  themeToggle: { en: 'Toggle color theme', fa: 'تغییر پوستهٔ رنگی' },
  homeUnavailableTitle: {
    en: 'Content unavailable',
    fa: 'محتوا در دسترس نیست',
  },
  homeUnavailableMessage: {
    en: 'Published content is not available yet.',
    fa: 'محتوای منتشرشده هنوز در دسترس نیست.',
  },
} as const satisfies Record<string, Record<Locale, string>>

/**
 * `Page title — brand` for `<title>`. Persian pages were never consistent about the brand
 * spelling, so existing titles stay byte-identical until the owner picks one:
 * `standard` is the shell brand name, `legacy` the long Persian spelling ("طاها محمدی"),
 * `latin` the English brand on both locales.
 */
export function brandedTitle(
  locale: Locale,
  title: string,
  spelling: 'standard' | 'legacy' | 'latin' = 'standard',
): string {
  const brand =
    spelling === 'latin'
      ? shellCopy.brandName.en
      : locale === 'fa' && spelling === 'legacy'
        ? 'طاها محمدی'
        : shellCopy.brandName[locale]
  return `${title} — ${brand}`
}
