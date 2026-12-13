/**
 * Account UI copy, in both locales (ADR-0012 & ADR-0013).
 */

export type AccountLocale = 'fa' | 'en'

const FA = {
  signIn: 'ورود',
  signInOrRegister: 'ورود / عضویت',
  signOut: 'خروج',
  register: 'ساختن حساب',
  email: 'نشانی ایمیل',
  password: 'گذرواژه',
  newPassword: 'گذرواژهٔ تازه',
  currentPassword: 'گذرواژهٔ کنونی',
  displayName: 'نام نمایشی',
  submit: 'ادامه',
  working: 'در حال انجام…',

  signInTitle: 'ورود به حساب',
  signInIntro:
    'با ورود، پیشرفت درس‌ها، امتیازها و کیف پول شما روی هر دستگاهی در دسترس است.',
  signInNoAccount: 'حساب ندارید؟',
  signInForgot: 'گذرواژه را فراموش کرده‌اید؟',

  registerTitle: 'ساختن حساب',
  registerIntro:
    'برای نگه‌داشتن پیشرفت درس‌ها، دریافت امتیاز و دسترسی به امکانات شخصی.',
  registerConsent: 'با شرایط استفاده و نگه‌داری داده‌های حساب موافقم.',
  registerSent:
    'اگر این نشانی تازه باشد، پیوند تأیید برای آن فرستاده شد. صندوق ورودی را ببینید.',
  registerHasAccount: 'حساب دارید؟',
  registerCodeLabel: 'کد معرف یا دعوت (اختیاری)',
  registerCodeApplied: 'کد دعوت/معرف اعمال شد:',

  verifyTitle: 'تأیید نشانی ایمیل',
  verifyWorking: 'در حال تأیید…',
  verifyDone: 'نشانی ایمیل تأیید شد. حالا می‌توانید وارد شوید.',
  verifyBad: 'این پیوند معتبر نیست یا منقضی شده است. پیوند تازه بخواهید.',
  verifyResend: 'فرستادن پیوند تازه',
  verifyResent: 'اگر حسابی در انتظار تأیید باشد، پیوند تازه فرستاده شد.',

  resetTitle: 'بازنشانی گذرواژه',
  resetIntro: 'نشانی ایمیل حساب را بنویسید تا پیوند بازنشانی فرستاده شود.',
  resetSent:
    'اگر حسابی با این نشانی باشد، پیوند بازنشانی فرستاده شد. صندوق ورودی را ببینید.',
  resetSetTitle: 'تعیین گذرواژهٔ تازه',
  resetDone: 'گذرواژه عوض شد. حالا می‌توانید وارد شوید.',

  emailConfirmTitle: 'تأیید نشانی تازه',
  emailConfirmDone: 'نشانی ایمیل حساب عوض شد.',

  settingsTitle: 'پروفایل و حساب من',
  settingsSignedInAs: 'وارد شده با',
  settingsProfile: 'اطلاعات پروفایل',
  settingsHandle: 'شناسهٔ عمومی',
  settingsHandleHelp: 'سه تا چهل نویسه؛ تنها حرف، رقم، خط تیره و زیرخط.',
  settingsLocale: 'زبان رابط',
  settingsTimezone: 'منطقهٔ زمانی',
  settingsBio: 'معرفی کوتاه',
  settingsPublicProfile: 'نمایهٔ من عمومی باشد',
  settingsPublicLink: 'پیوند پروفایل عمومی:',
  settingsSave: 'ذخیرهٔ تغییرات',
  settingsSaved: 'تغییرات ذخیره شد.',
  avatarLabel: 'تصویر پروفایل',
  avatarUpload: 'بارگذاری تصویر',
  avatarRemove: 'حذف تصویر',
  avatarHint: 'فرمت‌های مجاز: JPEG، PNG یا WebP — حداکثر ۲ مگابایت.',
  avatarSaved: 'تصویر پروفایل به‌روز شد.',

  settingsSecurity: 'امنیت و داده‌ها',
  settingsChangePassword: 'عوض‌کردن گذرواژه',
  settingsPasswordChanged: 'گذرواژه عوض شد. نشست‌های دیگر این حساب بسته شدند.',
  settingsChangeEmail: 'عوض‌کردن نشانی ایمیل',
  settingsEmailSent: 'پیوند تأیید به نشانی تازه فرستاده شد.',

  settingsLearning: 'پیشرفت و دوره‌ها',
  settingsNoEnrollments: 'هنوز در هیچ دوره‌ای پیشرفتی ثبت نشده است.',
  settingsCompleted: 'تکمیل‌شده',
  settingsInProgress: 'در حال یادگیری',
  settingsLessonsDone: 'درس خوانده‌شده',
  continueLearning: 'ادامه یادگیری',
  startFirstCourse: 'مشاهده دوره‌های آموزش',
  completedLessonsToggle: 'درس‌های تکمیل‌شده و نمرات کوییز',
  quizScore: 'کوییز',

  settingsClaim: 'انتقال پیشرفت از دستگاه دیگر',
  settingsClaimIntro:
    'اگر پیش از ساختن حساب پیشرفت را با کد ۱۲ رقمی نگه داشته بودید، کد را اینجا بنویسید.',
  settingsClaimDone: 'پیشرفت آن کد به حساب آمد و کد پاک شد.',
  settingsClaimBad: 'پیشرفتی با این کد پیدا نشد.',

  settingsData: 'داده‌های من',
  settingsExport: 'دانلود همهٔ داده‌ها (JSON)',
  settingsClose: 'بستن حساب',
  settingsCloseIntro:
    'بستن حساب نشانی ایمیل، نام و پیشرفت را پاک می‌کند و بازگشت‌پذیر نیست.',
  settingsCloseConfirm: 'برای بستن حساب، گذرواژه را بنویسید.',
  settingsClosed: 'حساب بسته شد.',

  // Header & Hub tabs
  navProfileProgress: 'پروفایل و پیشرفت',
  navAccess: 'دسترسی‌ها و کد هدیه',
  navCredits: 'کیف پول اعتبار',
  navRewards: 'امتیاز، جوایز و دعوت',
  navSecurity: 'امنیت و داده‌ها',
  navSettings: 'تنظیمات پروفایل',
  kpiLessons: 'درس تکمیل‌شده',
  kpiStreakXp: 'استریک و XP',
  kpiPoints: 'امتیاز قابل خرج',
  kpiCredits: 'اعتبار موجود',
  daysStreak: 'روز',

  // Access & promos
  redeemTitle: 'ثبت کد دعوت، هدیه یا ووچر',
  redeemPlaceholder: 'مثال: TM-XXXX',
  redeemBtn: 'اعمال کد',
  redeemDoneCredits: 'اعتبار به کیف پول شما اضافه شد.',
  redeemDoneAccess: 'دسترسی جدید برای حساب شما فعال شد.',
  activeGroupsTitle: 'گروه‌ها و کلاس‌های عضو',
  activeEntitlementsTitle: 'دسترسی‌ها و پلن‌های فعال',
  noEntitlements: 'هم‌اکنون از دسترسی استاندارد رایگان استفاده می‌کنید.',
  permanent: 'دائمی',
  expiresAt: 'اعتبار تا',
  quotaRemaining: 'باقی‌مانده',

  // Credits
  availableBalance: 'موجودی قابل دسترس',
  reservedBalance: 'رزروشده',
  promoBucket: 'اعتبار هدیه',
  monthlyBucket: 'اعتبار ماهانه',
  purchasedBucket: 'اعتبار خریداری‌شده',
  bucketDrainNote:
    'اعتبارهای هدیه و ماهانه به‌صورت خودکار زودتر از اعتبار خریداری‌شده مصرف می‌شوند.',
  ledgerTitle: 'تاریخچهٔ تراکنش‌های اعتبار',
  noLedger: 'هنوز تراکنش اعتباری ثبت نشده است.',
  approxValue: 'معادل تقریبی:',

  // Rewards & referrals
  nearestRewardPrefix: 'امتیاز دارید — تا دریافت جایزهٔ بعدی:',
  pointsNeeded: 'امتیاز دیگر',
  rewardsStoreTitle: 'فروشگاه جوایز',
  redeemRewardBtn: 'دریافت جایزه',
  notEnoughPoints: 'امتیاز ناکافی',
  rewardRedeemed: 'جایزه با موفقیت فعال شد!',
  myDiscountsTitle: 'کدهای تخفیف شخصی من',
  noPersonalCodes: 'هنوز کد تخفیف شخصی دریافت نکرده‌اید.',
  copyCode: 'کپی کد',
  copied: 'کپی شد!',
  inviteFriendsTitle: 'دعوت از دوستان',
  copyInviteLink: 'کپی لینک دعوت',
  referralSignedUp: 'ثبت‌نام‌شده',
  referralRewarded: 'پاداش گرفته‌شده',
  referralCreditsEarned: 'اعتبار هدیه',
  noReferralsYet: 'هنوز دوستی با کد شما عضو نشده است.',

  // Public profile
  publicProfileTitle: 'پروفایل عمومی عضو',
  publicProfileUnavailable: 'این پروفایل عمومی وجود ندارد یا خصوصی است.',
  backToEducation: 'بازگشت به بخش آموزش',
  joinedAt: 'عضویت از',
  earnedBadges: 'نشان‌های کسب‌شده',

  needSignIn: 'برای دیدن این صفحه وارد شوید.',
  noJs: 'این صفحه برای کار به جاوااسکریپت نیاز دارد. خواندن درس‌ها بدون آن کار می‌کند.',

  errCredentials: 'نشانی ایمیل یا گذرواژه درست نیست.',
  errCurrentPassword: 'گذرواژهٔ کنونی درست نیست.',
  errUnverified: 'نخست نشانی ایمیل را تأیید کنید.',
  errSuspended: 'این حساب معلق است.',
  errClosed: 'این حساب بسته شده است.',
  errWeak: 'گذرواژه ضعیف است؛ دست‌کم ۱۲ نویسه و نه‌چندان پیش‌پاافتاده.',
  errTaken: 'این نشانی در دسترس نیست.',
  errHandleTaken: 'این شناسه گرفته شده است.',
  errRate: 'تلاش‌های بسیار. کمی بعد دوباره امتحان کنید.',
  errToken: 'این پیوند معتبر نیست یا منقضی شده است.',
  errMail:
    'فرستادن ایمیل روی سرور پیکربندی نشده است، پس این کار الان ممکن نیست.',
  errOffline: 'ارتباط با سرور برقرار نشد.',
  errConsent: 'پذیرفتن شرایط لازم است.',
  errClosedRegistration: 'ساختن حساب تازه الان بسته است.',
  errPromoInvalid: 'این کد معتبر یا فعال نیست.',
  errPromoExpired: 'مهلت استفاده از این کد به پایان رسیده است.',
  errPromoExhausted: 'ظرفیت استفاده از این کد تکمیل شده است.',
  errPromoUsed: 'شما قبلاً از این کد استفاده کرده‌اید.',
  errSelfReferral: 'امکان استفاده از کد معرف خودتان وجود ندارد.',
  errInsufficientPoints: 'امتیاز شما برای این جایزه کافی نیست.',
  errRewardOutOfStock: 'موجودی این جایزه تمام شده است.',
  errRewardLimit: 'سقف مجاز دریافت این جایزه برای شما پر شده است.',
  errInvalidAvatar: 'فایل تصویر نامعتبر یا بزرگ‌تر از ۲ مگابایت است.',
  errGeneric: 'انجام نشد. دوباره امتحان کنید.',
} as const

const EN: Record<keyof typeof FA, string> = {
  signIn: 'Sign in',
  signInOrRegister: 'Sign in',
  signOut: 'Sign out',
  register: 'Create an account',
  email: 'Email address',
  password: 'Password',
  newPassword: 'New password',
  currentPassword: 'Current password',
  displayName: 'Display name',
  submit: 'Continue',
  working: 'Working…',

  signInTitle: 'Sign in',
  signInIntro:
    'Sign in to sync your lesson progress, points and credit wallet across devices.',
  signInNoAccount: 'No account yet?',
  signInForgot: 'Forgotten your password?',

  registerTitle: 'Create an account',
  registerIntro:
    'Keep your lesson progress across devices, earn reward points and manage your access.',
  registerConsent: 'I accept the terms of use and that account data is stored.',
  registerSent:
    'If that address is new, a confirmation link is on its way. Check your inbox.',
  registerHasAccount: 'Already have an account?',
  registerCodeLabel: 'Referral or invite code (optional)',
  registerCodeApplied: 'Invite / referral code applied:',

  verifyTitle: 'Confirm your email address',
  verifyWorking: 'Confirming…',
  verifyDone: 'Your email address is confirmed. You can sign in now.',
  verifyBad: 'This link is not valid any more. Ask for a new one.',
  verifyResend: 'Send a new link',
  verifyResent:
    'If an account is waiting to be confirmed, a new link was sent.',

  resetTitle: 'Reset your password',
  resetIntro: 'Give the account’s email address and a reset link will be sent.',
  resetSent:
    'If an account exists for that address, a reset link is on its way. Check your inbox.',
  resetSetTitle: 'Set a new password',
  resetDone: 'Your password is changed. You can sign in now.',

  emailConfirmTitle: 'Confirm your new address',
  emailConfirmDone: 'Your account’s email address is changed.',

  settingsTitle: 'My account',
  settingsSignedInAs: 'Signed in as',
  settingsProfile: 'Profile details',
  settingsHandle: 'Public handle',
  settingsHandleHelp:
    'Three to forty characters; letters, digits, - and _ only.',
  settingsLocale: 'Interface language',
  settingsTimezone: 'Timezone',
  settingsBio: 'Short bio',
  settingsPublicProfile: 'Make my profile public',
  settingsPublicLink: 'Public profile link:',
  settingsSave: 'Save changes',
  settingsSaved: 'Changes saved.',
  avatarLabel: 'Profile photo',
  avatarUpload: 'Upload photo',
  avatarRemove: 'Remove photo',
  avatarHint: 'JPEG, PNG or WebP up to 2 MB.',
  avatarSaved: 'Profile photo updated.',

  settingsSecurity: 'Security & data',
  settingsChangePassword: 'Change password',
  settingsPasswordChanged:
    'Password changed. This account’s other sessions were ended.',
  settingsChangeEmail: 'Change email address',
  settingsEmailSent: 'A confirmation link was sent to the new address.',

  settingsLearning: 'Progress & courses',
  settingsNoEnrollments: 'No course progress recorded yet.',
  settingsCompleted: 'Completed',
  settingsInProgress: 'In progress',
  settingsLessonsDone: 'lessons done',
  continueLearning: 'Continue learning',
  startFirstCourse: 'Browse courses',
  completedLessonsToggle: 'Completed lessons & quiz scores',
  quizScore: 'Quiz',

  settingsClaim: 'Bring progress from another device',
  settingsClaimIntro:
    'If you kept progress behind a 12-character code before signing up, enter it here once.',
  settingsClaimDone:
    'That code’s progress is now on your account and the code is gone.',
  settingsClaimBad: 'No progress is stored under that code.',

  settingsData: 'My data',
  settingsExport: 'Download everything (JSON)',
  settingsClose: 'Close account',
  settingsCloseIntro:
    'Closing removes your email address, your name and your progress. It cannot be undone.',
  settingsCloseConfirm: 'Enter your password to close the account.',
  settingsClosed: 'The account is closed.',

  navProfileProgress: 'Profile & Progress',
  navAccess: 'Access & Codes',
  navCredits: 'Credit Wallet',
  navRewards: 'Points & Rewards',
  navSecurity: 'Security & Data',
  navSettings: 'Profile Settings',
  kpiLessons: 'Lessons done',
  kpiStreakXp: 'Streak & XP',
  kpiPoints: 'Spendable points',
  kpiCredits: 'Available credits',
  daysStreak: 'days',

  redeemTitle: 'Redeem invite, gift or voucher code',
  redeemPlaceholder: 'e.g. TM-XXXX',
  redeemBtn: 'Redeem code',
  redeemDoneCredits: 'Credits were added to your wallet.',
  redeemDoneAccess: 'New access was activated for your account.',
  activeGroupsTitle: 'Groups & cohorts',
  activeEntitlementsTitle: 'Active access & plans',
  noEntitlements: 'You currently have standard free access.',
  permanent: 'Permanent',
  expiresAt: 'Valid until',
  quotaRemaining: 'remaining',

  availableBalance: 'Available balance',
  reservedBalance: 'Reserved',
  promoBucket: 'Promo credits',
  monthlyBucket: 'Monthly credits',
  purchasedBucket: 'Purchased credits',
  bucketDrainNote:
    'Promo and monthly credits are automatically spent before purchased credits.',
  ledgerTitle: 'Credit transaction history',
  noLedger: 'No credit transactions recorded yet.',
  approxValue: 'Approx. value:',

  nearestRewardPrefix: 'points available — next reward:',
  pointsNeeded: 'more points needed',
  rewardsStoreTitle: 'Rewards store',
  redeemRewardBtn: 'Redeem',
  notEnoughPoints: 'Not enough points',
  rewardRedeemed: 'Reward redeemed!',
  myDiscountsTitle: 'My personal discount codes',
  noPersonalCodes: 'You have not claimed any personal discount codes yet.',
  copyCode: 'Copy code',
  copied: 'Copied!',
  inviteFriendsTitle: 'Invite friends',
  copyInviteLink: 'Copy invite link',
  referralSignedUp: 'Signed up',
  referralRewarded: 'Rewarded',
  referralCreditsEarned: 'Credits earned',
  noReferralsYet: 'No friends have joined with your link yet.',

  publicProfileTitle: 'Public member profile',
  publicProfileUnavailable: 'This public profile is unavailable or private.',
  backToEducation: 'Back to Education',
  joinedAt: 'Joined',
  earnedBadges: 'Earned badges',

  needSignIn: 'Sign in to see this page.',
  noJs: 'This page needs JavaScript. Reading the lessons does not.',

  errCredentials: 'That email address or password is wrong.',
  errCurrentPassword: 'That current password is wrong.',
  errUnverified: 'Confirm your email address first.',
  errSuspended: 'This account is suspended.',
  errClosed: 'This account is closed.',
  errWeak:
    'That password is too weak: at least 12 characters, and not a common one.',
  errTaken: 'That address is not available.',
  errHandleTaken: 'That handle is taken.',
  errRate: 'Too many attempts. Try again a little later.',
  errToken: 'This link is not valid any more.',
  errMail:
    'Outbound mail is not configured on the server, so this cannot be done now.',
  errOffline: 'The server could not be reached.',
  errConsent: 'Accepting the terms is required.',
  errClosedRegistration: 'New accounts are closed at the moment.',
  errPromoInvalid: 'This code is invalid or inactive.',
  errPromoExpired: 'This code has expired.',
  errPromoExhausted: 'This code has reached its usage limit.',
  errPromoUsed: 'You have already used this code.',
  errSelfReferral: 'You cannot use your own referral code.',
  errInsufficientPoints: 'You do not have enough points for this reward.',
  errRewardOutOfStock: 'This reward is out of stock.',
  errRewardLimit: 'You have reached the redemption limit for this reward.',
  errInvalidAvatar: 'Invalid image file or larger than 2 MB.',
  errGeneric: 'That did not work. Try again.',
}

export type AccountCopy = Record<keyof typeof FA, string>

export function accountCopy(locale: AccountLocale): AccountCopy {
  return locale === 'fa' ? { ...FA } : { ...EN }
}

export function errorText(code: string, copy: AccountCopy): string {
  switch (code) {
    case 'CREDENTIALS_INVALID':
      return copy.errCredentials
    case 'EMAIL_UNVERIFIED':
      return copy.errUnverified
    case 'ACCOUNT_SUSPENDED':
      return copy.errSuspended
    case 'ACCOUNT_CLOSED':
      return copy.errClosed
    case 'PASSWORD_WEAK':
      return copy.errWeak
    case 'EMAIL_TAKEN':
      return copy.errTaken
    case 'HANDLE_TAKEN':
      return copy.errHandleTaken
    case 'RATE_LIMITED':
      return copy.errRate
    case 'TOKEN_INVALID':
    case 'TOKEN_EXPIRED':
      return copy.errToken
    case 'EMAIL_UNAVAILABLE':
      return copy.errMail
    case 'OFFLINE':
      return copy.errOffline
    case 'CONSENT_REQUIRED':
      return copy.errConsent
    case 'FORBIDDEN':
      return copy.errClosedRegistration
    case 'NOT_FOUND':
      return copy.settingsClaimBad
    case 'PROMO_INVALID':
      return copy.errPromoInvalid
    case 'PROMO_EXPIRED':
      return copy.errPromoExpired
    case 'PROMO_EXHAUSTED':
      return copy.errPromoExhausted
    case 'PROMO_ALREADY_USED':
      return copy.errPromoUsed
    case 'SELF_REFERRAL_FORBIDDEN':
      return copy.errSelfReferral
    case 'INSUFFICIENT_POINTS':
      return copy.errInsufficientPoints
    case 'REWARD_OUT_OF_STOCK':
      return copy.errRewardOutOfStock
    case 'REWARD_LIMIT_REACHED':
      return copy.errRewardLimit
    case 'INVALID_AVATAR':
      return copy.errInvalidAvatar
    default:
      return copy.errGeneric
  }
}
