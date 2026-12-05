import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { compileLmd } from '../lib/learning/lmd'
import {
  DIRECTIVES,
  FENCES,
  QUIZ_TYPES,
  registryContract,
  WIDGETS,
  type Json,
  type Schema,
} from './registry'

const ctx = { locale: 'en' as const, glossaryHref: '/g/' }
const issues = (snippet: string) =>
  compileLmd(`## S\n\n${snippet}\n`, ctx).issues.map(
    (i) => `${i.code}: ${i.message}`,
  )

/** Minimal JSON Schema check for the subset the registry uses. */
function check(value: Json | undefined, s: Schema, path = '$'): string[] {
  const out: string[] = []
  if (value === undefined) return out
  const types = s.type ? ([] as string[]).concat(s.type) : []
  const kind = Array.isArray(value)
    ? 'array'
    : value === null
      ? 'null'
      : typeof value === 'object'
        ? 'object'
        : typeof value
  if (types.length && !types.includes(kind)) out.push(`${path}: ${kind}`)
  if (s.enum && !s.enum.includes(value)) out.push(`${path}: not in enum`)
  if (Array.isArray(value)) {
    if (s.minItems !== undefined && value.length < s.minItems)
      out.push(`${path}: too short`)
    if (s.maxItems !== undefined && value.length > s.maxItems)
      out.push(`${path}: too long`)
    if (s.items)
      value.forEach((v, i) => out.push(...check(v, s.items!, `${path}[${i}]`)))
  }
  if (kind === 'object' && s.properties) {
    const obj = value as Record<string, Json>
    for (const r of s.required ?? [])
      if (!(r in obj)) out.push(`${path}.${r}: required`)
    for (const [k, v] of Object.entries(obj)) {
      const sub = s.properties[k]
      if (!sub && s.additionalProperties === false)
        out.push(`${path}.${k}: unknown`)
      else if (sub) out.push(...check(v, sub, `${path}.${k}`))
    }
  }
  return out
}

const fenceBody = (snippet: string) =>
  snippet.match(/```widget \w+\n([\s\S]*?)```/)?.[1] ?? ''

describe('registry (P2-01)', () => {
  it('matches the committed contract', () => {
    const file = readFileSync('contracts/lx-widgets.schema.json', 'utf8')
    expect(JSON.parse(file)).toEqual(
      JSON.parse(JSON.stringify(registryContract())),
    )
  })

  it('has unique names and labels in both languages', () => {
    for (const list of [WIDGETS, FENCES, QUIZ_TYPES, DIRECTIVES]) {
      const names = list.map((e) => e.name)
      expect(new Set(names).size).toBe(names.length)
      for (const e of list) expect(e.label.fa && e.label.en).toBeTruthy()
    }
  })

  for (const w of WIDGETS.filter((w) => w.status === 'ready'))
    it(`widget ${w.name}: snippet compiles and fits its schema`, () => {
      expect(issues(w.snippet)).toEqual([])
      expect(check(parse(fenceBody(w.snippet)), w.schema)).toEqual([])
      for (const f of w.translatable)
        expect([
          'caption',
          'alt',
          ...Object.keys(w.schema.properties ?? {}),
        ]).toContain(f)
    })

  for (const e of [...FENCES, ...QUIZ_TYPES, ...DIRECTIVES])
    // figure needs a real media item from the CMS, so it is not compiled here.
    if (e.snippet && e.name !== 'figure')
      it(`${e.name}: snippet compiles`, () => {
        // :out needs a variable declared before it.
        const wrap =
          e.name === 'out' ? `:num[3]{#k min=1 max=5} ${e.snippet}` : e.snippet
        expect(issues(wrap)).toEqual([])
      })

  it('every custom element has a lazy loader in the reader (Q2-01)', () => {
    const reader = readFileSync('src/learning/reader.ts', 'utf8')
    const elements = [...WIDGETS, ...FENCES, ...DIRECTIVES]
      .map((e) => e.element)
      .filter((x): x is string => !!x)
    for (const el of elements) expect(reader).toContain(`'${el}':`)
  })
})
