/** Shared ADR-0014 access metadata helpers (no credits/checkout coupling). */

export type DeniedVisibility = 'show_locked' | 'hide'
export type AccessPreviewMode = 'none' | 'summary' | 'first_n_blocks'

export interface ContentAccessMeta {
  locked?: boolean
  accessMode?: string
  deniedVisibility?: DeniedVisibility
  previewMode?: AccessPreviewMode
  previewTruncated?: boolean
  reason?: string
}

export function isContentLocked(
  item: { access?: ContentAccessMeta | null } | null | undefined,
): boolean {
  return Boolean(item?.access?.locked)
}

export function accessApiEndpoint(
  locale: 'fa' | 'en',
  targetType: string,
  targetKey: string,
): string | null {
  const safeLocale = locale === 'en' ? 'en' : 'fa'
  const enc = (s: string) => encodeURIComponent(s)
  switch (targetType) {
    case 'article':
      return `/api/articles/${safeLocale}/${enc(targetKey)}`
    case 'project':
      return `/api/projects/${safeLocale}/${enc(targetKey)}`
    case 'book':
      return `/api/books/${safeLocale}/${enc(targetKey)}`
    case 'course':
      return `/api/courses/${safeLocale}/${enc(targetKey)}`
    case 'lesson': {
      const [courseSlug, lessonSlug] = targetKey.split('/')
      if (!courseSlug || !lessonSlug) return null
      return `/api/v1/lessons/${safeLocale}/${enc(courseSlug)}/${enc(lessonSlug)}`
    }
    default:
      return null
  }
}

export function privateItemViewerHref(
  locale: 'fa' | 'en',
  targetType: string,
  targetKey: string,
): string {
  const params = new URLSearchParams({ type: targetType, key: targetKey })
  return `/${locale}/access/item/?${params.toString()}`
}

export function lockCopy(locale: 'fa' | 'en', reason?: string) {
  const isDenied = reason === 'explicit_deny'
  if (locale === 'en') {
    return {
      badge: isDenied ? 'Access restricted' : 'Members only',
      title: isDenied
        ? 'Your account does not have access to this item'
        : 'This content is restricted',
      body: isDenied
        ? 'An explicit restriction applies to this item for your account. Contact us if you believe this is a mistake.'
        : 'Sign in with an authorized account, or contact us to request access.',
      signIn: 'Sign in',
      contact: 'Request access',
      previewNote: 'Preview shown above — sign in to read the full content.',
      unlockedLabel: 'Unlocked for your account',
      privateBadge: 'Private access',
      privateSectionTitle: 'Shared with your account',
    }
  }
  return {
    badge: isDenied ? 'دسترسی محدود شده' : 'مخصوص اعضای مجاز',
    title: isDenied
      ? 'دسترسی حساب شما به این آیتم بسته شده است'
      : 'این محتوا دسترسی محدود دارد',
    body: isDenied
      ? 'برای حساب شما محدودیت اختصاصی روی این آیتم ثبت شده است. در صورت نیاز می‌توانید پیام بدهید.'
      : 'برای مشاهده کامل با حساب مجاز وارد شوید یا برای درخواست دسترسی پیام بدهید.',
    signIn: 'ورود به حساب',
    contact: 'درخواست دسترسی',
    previewNote:
      'پیش‌نمایش نمایش داده شده است — برای مطالعه کامل وارد حساب شوید.',
    unlockedLabel: 'برای حساب شما باز شده است',
    privateBadge: 'دسترسی اختصاصی',
    privateSectionTitle: 'محتوای اختصاصی حساب شما',
  }
}
