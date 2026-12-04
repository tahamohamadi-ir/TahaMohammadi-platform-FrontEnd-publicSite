import { describe, expect, it } from 'vitest'
import { compileInlineLmd } from './lmd'
import {
  chapterXraySvg,
  conceptLabel,
  hasXray,
  manualXray,
  outsideRequires,
  wrapText,
  type XrayLesson,
} from './xray'

const lesson = (
  slug: string,
  concepts: string[],
  requires: string[] = [],
): XrayLesson => ({
  slug,
  href: `/c/lessons/${slug}/`,
  label: slug,
  title: `Lesson ${slug}`,
  concepts: concepts.map((c) => ({
    slug: c,
    label: c,
    href: c === 'basis' ? '/c/glossary/#basis' : undefined,
  })),
  requires,
})

describe('chapter x-ray', () => {
  it('wraps and clips text', () => {
    expect(wrapText('aa bb cc', 5, 3)).toEqual(['aa bb', 'cc'])
    expect(wrapText('one two three four', 9, 1)).toEqual(['one two…'])
    expect(wrapText('abcdefghij', 5, 2)).toEqual(['abcd…'])
  })

  it('needs two lessons and a concept', () => {
    expect(hasXray([lesson('a', ['x'])])).toBe(false)
    expect(hasXray([lesson('a', []), lesson('b', [])])).toBe(false)
    expect(hasXray([lesson('a', []), lesson('b', ['x'])])).toBe(true)
    expect(chapterXraySvg([lesson('a', [])], false, 'X')).toBe('')
  })

  it('lists prerequisites from outside the chapter once', () => {
    const ls = [lesson('a', ['x'], ['z', 'y']), lesson('b', ['x'], ['a', 'z'])]
    expect(outsideRequires(ls)).toEqual(['z', 'y'])
  })

  it('draws boxes, linked pills and one arrow per prerequisite', () => {
    const ls = [
      lesson('a', ['basis', 'span']),
      lesson('b', ['rank'], ['a']),
      lesson('c', [], ['a']),
      lesson('d', ['kernel'], ['b', 'outside']),
    ]
    const svg = chapterXraySvg(ls, true, 'X <ray>', 'ch 4')
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg).toContain('aria-label="X &lt;ray&gt;"')
    expect(svg).toContain('direction="rtl"')
    expect(svg.match(/class="b"/g)).toHaveLength(4)
    expect(svg.match(/class="p"/g)).toHaveLength(4)
    expect(svg).toContain('href="/c/glossary/#basis"')
    expect(svg.match(/class="e"/g)).toHaveLength(3)
    expect(svg).toContain('id="xa-ch4"')
  })

  it('humanises concept slugs without a glossary term', () => {
    expect(conceptLabel('linear-maps_and')).toBe('linear maps and')
  })

  it('finds a hand-written x-ray box in a chapter summary', () => {
    expect(manualXray('Plain *summary*.')).toBeNull()
    expect(manualXray(undefined)).toBeNull()
    const box = '::::xray\nRead 1.1 first.\n:::note\nNested.\n:::\nEnd.\n::::'
    // A plain box with no nesting.
    expect(manualXray('x\n:::xray\nOnly text.\n:::\ny')).toBe(
      ':::xray\nOnly text.\n:::',
    )
    expect(manualXray(`Intro.\n\n${box}\n\nAfter.`)).toBe(box)
    expect(manualXray(`Intro.\r\n${box.replace(/\n/g, '\r\n')}`)).toBe(box)
    // An unclosed box is not used; :::xrayish is another name.
    expect(manualXray(':::xray\nNo end.')).toBeNull()
    expect(manualXray(':::xrayish\nx\n:::')).toBeNull()
    // What the chapter's first lesson renders.
    const html = compileInlineLmd(box, { locale: 'en' })
    expect(html).toContain('lx-box--xray')
    expect(html).toContain('lx-box--note')
    expect(html).not.toContain(':::')
  })
})
