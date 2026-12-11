import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { accountCopy, errorText } from './copy'

const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('public-site account hub & header integration (ADR-0013)', () => {
  it('keeps fa and en account copy in parity and maps ADR-0013 errors', () => {
    const fa = accountCopy('fa')
    const en = accountCopy('en')
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort())

    for (const [k, v] of Object.entries(fa)) {
      expect(v.trim().length, `fa.${k}`).toBeGreaterThan(0)
      expect(en[k as keyof typeof en].trim().length, `en.${k}`).toBeGreaterThan(
        0,
      )
    }

    for (const code of [
      'PROMO_INVALID',
      'PROMO_EXPIRED',
      'PROMO_EXHAUSTED',
      'PROMO_ALREADY_USED',
      'SELF_REFERRAL_FORBIDDEN',
      'INSUFFICIENT_POINTS',
      'REWARD_OUT_OF_STOCK',
      'REWARD_LIMIT_REACHED',
      'INVALID_AVATAR',
    ]) {
      expect(errorText(code, fa)).not.toBe(fa.errGeneric)
      expect(errorText(code, en)).not.toBe(en.errGeneric)
    }
  })

  it('wires HeaderAccountControl into Header.astro and migrates account.css to v4 tokens', () => {
    const header = readFileSync(
      path.join(srcRoot, 'components', 'Header.astro'),
      'utf8',
    )
    const css = readFileSync(
      path.join(srcRoot, 'styles', 'account.css'),
      'utf8',
    )

    expect(header).toContain('HeaderAccountControl')
    expect(css).toContain('var(--surface)')
    expect(css).toContain('var(--accent)')
    expect(css).not.toContain('@media (prefers-color-scheme: dark)')
  })

  it('ships 6-tab member hub, register referral/invite field, and public member page', () => {
    const hubPath = path.join(
      srcRoot,
      'pages',
      '[locale]',
      'account',
      'index.astro',
    )
    const regPath = path.join(
      srcRoot,
      'pages',
      '[locale]',
      'account',
      'register.astro',
    )
    const pubPath = path.join(
      srcRoot,
      'pages',
      '[locale]',
      'member',
      'index.astro',
    )

    expect(existsSync(hubPath)).toBe(true)
    expect(existsSync(regPath)).toBe(true)
    expect(existsSync(pubPath)).toBe(true)

    const hub = readFileSync(hubPath, 'utf8')
    for (const tab of [
      'progress',
      'profile',
      'access',
      'credits',
      'rewards',
      'security',
    ]) {
      expect(hub).toContain(`data-tab="${tab}"`)
      expect(hub).toContain(`data-tabpanel="${tab}"`)
    }

    const reg = readFileSync(regPath, 'utf8')
    expect(reg).toContain('name="promoOrRefCode"')
  })
})
