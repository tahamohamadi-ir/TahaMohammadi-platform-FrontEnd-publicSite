import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const repositoryRoot = path.resolve(testDir, '..', '..')
const acceptedPublicSchemaSha256 =
  '700effdd604b1b479fae6d1ec063411d711a0c6861b9766bd8ffbded13b7d70b'
const generatedPath = path.join(
  repositoryRoot,
  'src',
  'generated',
  'public-api.ts',
)
const generatedPinPath = path.join(
  repositoryRoot,
  'src',
  'generated',
  'openapi-hash.json',
)
const shaPinPath = path.join(
  repositoryRoot,
  'contracts',
  'openapi.public.sha256',
)

/** Final public consumer-type sync (PU-SYNC-public, I08). The generated types
 * must come from the accepted backend snapshot — never a drifted or invented
 * schema — and must cover the final operations families build on. */
describe('PU-SYNC-public product contract (I08)', () => {
  it('pins the accepted public snapshot before trusting generated types', () => {
    const pin = JSON.parse(readFileSync(generatedPinPath, 'utf8')) as {
      artifact?: string
      sha256?: string
      openapiVersion?: string
      pathCount?: number
    }
    expect(pin.artifact).toBe('public-openapi.json')
    expect(pin.sha256).toBe(acceptedPublicSchemaSha256)
    expect(readFileSync(shaPinPath, 'utf8').trim()).toBe(pin.sha256)
    // Acceptance 2026-09-06, re-pinned 2026-09-08 twice (featured/brand,
    // then journey projection + the two Task-19 Atlas routes
    // (GET /api/atlas/{locale}, GET /api/atlas/preview): 51 paths, version 0.4.0.
    expect(pin.openapiVersion).toBe('0.4.0')
    // 2026-11-13: + GET /api/v1/pages/{locale} and /api/v1/pages/{locale}/{slug}: 53 paths.
    // 2026-12-04 (ADR-0012): + the 19 /api/account/* member paths: 75 paths.
    // 2026-12-11 (ADR-0013): + 13 member account paths: 88 paths.
    // 2026-12-11 (ROADMAP-V1): + GET /api/roadmaps/{locale} and /{slug}: 90 paths.
    expect(pin.pathCount).toBe(90)
  })

  it('exposes the final public operations in generated types', () => {
    const generated = readFileSync(generatedPath, 'utf8')
    for (const route of [
      '"/api/v1/records/{locale}/resolve"',
      '"/api/graph/{locale}"',
      '"/api/v1/lessons/{locale}"',
      '"/api/v1/collections/{locale}"',
      '"/api/v1/series/{locale}/{slug}"',
      '"/api/v1/site/{locale}"',
      '"/api/v1/analytics/events"',
    ]) {
      expect(generated, `generated types must include ${route}`).toContain(
        route,
      )
    }
    for (const schema of [
      'RecordResolveOut',
      'LessonDetailOut',
      'CollectionDetailOut',
      'SeriesDetailOut',
      'LocalizedSiteSettingsPublicOut',
      'ArticleDetailOut',
      'PublicationDetailOut',
      'ProjectDetailOut',
    ]) {
      expect(generated, `generated types must include ${schema}`).toContain(
        schema,
      )
    }
  })

  it('keeps legacy public operations (additive compatibility)', () => {
    const generated = readFileSync(generatedPath, 'utf8')
    for (const route of [
      '"/api/articles/{locale}"',
      '"/api/books/{locale}/{slug}"',
      '"/api/downloads/{locale}/{slug}/file"',
      '"/api/talks/{locale}/{slug}"',
    ]) {
      expect(generated, `legacy route must survive: ${route}`).toContain(route)
    }
  })

  it('keeps admin-only operations out of the public consumer', () => {
    const generated = readFileSync(generatedPath, 'utf8')
    expect(generated).not.toContain('publication-jobs')
    expect(generated).not.toContain('/api/v1/admin/')
  })
})
