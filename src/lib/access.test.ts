import { describe, expect, it } from 'vitest'
import {
  accessApiEndpoint,
  isContentLocked,
  lockCopy,
  privateItemViewerHref,
} from './access'

describe('ADR-0014 access helpers', () => {
  it('detects locked items safely', () => {
    expect(isContentLocked(null)).toBe(false)
    expect(isContentLocked({})).toBe(false)
    expect(isContentLocked({ access: { locked: false } })).toBe(false)
    expect(isContentLocked({ access: { locked: true } })).toBe(true)
  })

  it('maps target types to the right authenticated API endpoint', () => {
    expect(accessApiEndpoint('fa', 'project', 'my-proj')).toBe(
      '/api/projects/fa/my-proj',
    )
    expect(accessApiEndpoint('en', 'book', 'dash-book')).toBe(
      '/api/books/en/dash-book',
    )
    expect(accessApiEndpoint('fa', 'article', 'intro-ai')).toBe(
      '/api/articles/fa/intro-ai',
    )
    expect(accessApiEndpoint('fa', 'lesson', 'lin-alg/l1')).toBe(
      '/api/v1/lessons/fa/lin-alg/l1',
    )
    expect(accessApiEndpoint('en', 'lesson', 'bad')).toBeNull()
  })

  it('builds private viewer URLs and bilingual lock copy without credits copy', () => {
    expect(privateItemViewerHref('fa', 'project', 'secret')).toBe(
      '/fa/access/item/?type=project&key=secret',
    )
    const en = lockCopy('en', 'explicit_deny')
    expect(en.signIn).toBe('Sign in')
    expect(en.contact).toBe('Request access')
    expect(en.body.toLowerCase()).not.toContain('credit')
    const fa = lockCopy('fa', 'entitlement_required')
    expect(fa.signIn).toContain('ورود')
    expect(fa.contact).toContain('درخواست')
  })
})
