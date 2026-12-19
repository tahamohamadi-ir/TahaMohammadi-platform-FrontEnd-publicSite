import { describe, expect, it } from 'vitest'
import {
  getCvUnavailableCopy,
  resolveCvAlternateAvailability,
  resumeExportHref,
} from './cv-content'

describe('Data-driven CV helpers', () => {
  it('builds safe export URLs for html/print, markdown, and json', () => {
    expect(resumeExportHref('fa', 'academic', 'html', true)).toBe(
      '/api/v1/cv/fa/academic/export?format=html&print=1',
    )
    expect(resumeExportHref('en', 'industry', 'md')).toBe(
      '/api/v1/cv/en/industry/export?format=md',
    )
    expect(resumeExportHref('en', 'academic', 'json')).toBe(
      '/api/v1/cv/en/academic/export?format=json',
    )
  })

  it('reports availability when model is ready and localized unavailable copy otherwise', () => {
    expect(
      resolveCvAlternateAvailability({
        status: 'ready',
        downloads: [],
        resumes: [],
      }),
    ).toBe(true)
    expect(resolveCvAlternateAvailability({ status: 'unavailable' })).toBe(
      false,
    )
    expect(getCvUnavailableCopy('fa').message).toContain('رزومه')
  })
})
