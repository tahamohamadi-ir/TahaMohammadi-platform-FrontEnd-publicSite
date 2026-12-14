import { it, expect } from 'vitest'
import { localePath } from './navigation'
import { compileInlineLmd } from './learning/lmd'

it.each(['fa', 'en'] as const)(
  'resolves %s home actions to the locale root',
  (locale) => {
    expect(localePath(locale, 'home')).toBe(localePath(locale))
  },
)

it('only links lesson terms to existing glossary entries', () => {
  const html = compileInlineLmd(':term[Missing] and :term[Graph]', {
    locale: 'en',
    glossaryHref: '/g/',
    glossary: { graph: { term: 'Graph', definition: 'Definition' } },
  })
  expect(html).toContain('Missing')
  expect(html).not.toContain('#missing')
  expect(html).toContain('/g/#graph')
})
