import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The lab origin's safety is configuration; keep its parts in step.
const read = (path: string) => readFileSync(path, 'utf8')

describe('Python lab hosting', () => {
  const nginx = read('deploy/nginx-public.conf')
  const headers = read('deploy/lab-headers.inc')

  it('never serves the runner on the main hostname', () => {
    expect(nginx).toMatch(/location \^~ \/_lab\/ \{\s+return 404;/)
  })

  it('sends the policy that the local runner is tested with', () => {
    const local = read('scripts/serve-lab.mjs')
    for (const rule of [
      "default-src 'none'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "worker-src 'self'",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
    ]) {
      expect(headers).toContain(rule)
      expect(local).toContain(rule)
    }
    expect(headers).toContain('frame-ancestors https://tahamohamadi.ir;')
  })

  it('installs the headers file with the nginx config', () => {
    for (const path of [
      'deploy/Dockerfile.prod',
      '.github/workflows/deploy-production.yml',
    ])
      expect(read(path)).toContain('lab-headers.inc')
    const lab = nginx.slice(nginx.indexOf('server_name lab.'))
    expect(lab.match(/include [^;]+lab-headers\.inc;/g)).toHaveLength(
      lab.match(/location /g)!.length,
    )
  })

  it('hands the lab origin to the production build', () => {
    expect(read('deploy/Dockerfile.prod')).toContain(
      'PUBLIC_LAB_ORIGIN=$PUBLIC_LAB_ORIGIN',
    )
    expect(read('.github/workflows/deploy-production.yml')).toContain(
      '--build-arg PUBLIC_LAB_ORIGIN=https://lab.tahamohamadi.ir',
    )
  })
})
