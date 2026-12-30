import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import CourseCard from './CourseCard.astro'
import CourseHome from './CourseHome.astro'

it.each(['fa', 'en'])(
  'shares each sketch between card and course home (%s)',
  async (locale) => {
    const renderer = await AstroContainer.create()
    const files = readdirSync('public/course-art/sketchbook')
    expect(files).toContain('education.webp')
    for (const file of files.filter((name) => name !== 'education.webp')) {
      const slug = file.replace(/\.webp$/, '')
      const props = {
        locale,
        course: {
          slug,
          title: slug,
          chapters: [],
          course_kind: 'study',
          cover: { url: '/old.webp' },
        },
        subject: { id: slug, title: slug },
        prerequisites: [],
        roadmaps: [],
      }
      for (const component of [CourseCard, CourseHome]) {
        const html = await renderer.renderToString(component, { props })
        expect(html).toContain('/course-art/sketchbook/' + file)
        expect(html).not.toContain('/old.webp')
      }
    }
  },
)
