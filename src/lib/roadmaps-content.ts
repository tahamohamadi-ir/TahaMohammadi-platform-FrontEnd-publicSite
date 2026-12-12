/**
 * Learning roadmaps (ROADMAP-V1): build-time loaders for `/api/roadmaps/*`,
 * and the reverse index that lets lesson and course pages say which roadmaps
 * they belong to. Only published roadmaps are served; links were resolved by
 * the backend against what is published in the locale.
 */

import { parseJsonResponse } from './api/client'
import { canFetchPublicApi } from './api/resolve-url'
import { publicFetch } from './api/public-fetch'
import type { Locale } from './navigation'
import type { components } from '../generated/public-api'

export type RoadmapListItem = components['schemas']['RoadmapListOut']
export type RoadmapDetail = components['schemas']['RoadmapDetailOut']
export type RoadmapStage = components['schemas']['RoadmapStageOut']
export type RoadmapNode = components['schemas']['RoadmapNodeOut']
export type RoadmapLink = components['schemas']['RoadmapLinkOut']

async function fetchJson<T>(path: string): Promise<T> {
  const response = await publicFetch(path, {
    headers: { Accept: 'application/json' },
  })
  return parseJsonResponse<T>(response)
}

const listCache = new Map<Locale, Promise<RoadmapListItem[]>>()
const detailCache = new Map<string, Promise<RoadmapDetail | null>>()

/** Published roadmaps for a locale; [] when the API is unavailable. */
export function getRoadmaps(locale: Locale): Promise<RoadmapListItem[]> {
  if (!listCache.has(locale)) {
    listCache.set(
      locale,
      (async () => {
        if (!canFetchPublicApi()) return []
        try {
          const items = await fetchJson<RoadmapListItem[]>(
            `/api/roadmaps/${locale}`,
          )
          return Array.isArray(items) ? items : []
        } catch {
          return []
        }
      })(),
    )
  }
  return listCache.get(locale)!
}

export function getRoadmap(
  locale: Locale,
  slug: string,
): Promise<RoadmapDetail | null> {
  const key = `${locale}/${slug}`
  if (!detailCache.has(key)) {
    detailCache.set(
      key,
      (async () => {
        if (!canFetchPublicApi()) return null
        try {
          const item = await fetchJson<RoadmapDetail>(
            `/api/roadmaps/${locale}/${encodeURIComponent(slug)}`,
          )
          return item && item.slug === slug ? item : null
        } catch {
          return null
        }
      })(),
    )
  }
  return detailCache.get(key)!
}

export interface RoadmapBacklink {
  roadmapSlug: string
  roadmapTitle: string
  stageTitle: string
  nodeId: string
  nodeLabel: string
  href: string
}

export interface RoadmapPrerequisite extends RoadmapBacklink {
  /** A published page for the prerequisite step, when it has one. */
  target: { title: string; href: string } | null
}

export interface RoadmapIndex {
  /** `course/lesson` -> roadmap steps that link to the lesson (directly or by chapter). */
  lessons: Map<string, RoadmapBacklink[]>
  /** course slug -> roadmap steps that link to the course, a chapter or a lesson of it. */
  courses: Map<string, RoadmapBacklink[]>
  /** `course/lesson` -> earlier steps, in another course, that a step of this lesson requires. */
  prerequisites: Map<string, RoadmapPrerequisite[]>
}

function push<T extends RoadmapBacklink>(
  map: Map<string, T[]>,
  key: string,
  item: T,
): void {
  const list = map.get(key) ?? []
  if (
    !list.some(
      (b) => b.roadmapSlug === item.roadmapSlug && b.nodeId === item.nodeId,
    )
  )
    list.push(item)
  map.set(key, list)
}

/** Pure: build the reverse index from roadmap details. */
export function buildRoadmapIndex(
  locale: Locale,
  roadmaps: RoadmapDetail[],
): RoadmapIndex {
  const index: RoadmapIndex = {
    lessons: new Map(),
    courses: new Map(),
    prerequisites: new Map(),
  }
  for (const roadmap of roadmaps) {
    const nodes = new Map<string, { node: RoadmapNode; stage: RoadmapStage }>()
    for (const stage of roadmap.stages)
      for (const node of stage.nodes) nodes.set(node.id, { node, stage })
    const backlink = (node: RoadmapNode, stage: RoadmapStage) => ({
      roadmapSlug: roadmap.slug,
      roadmapTitle: roadmap.title,
      stageTitle: stage.title,
      nodeId: node.id,
      nodeLabel: node.label,
      href: `/${locale}/roadmaps/${roadmap.slug}/#n-${node.id}`,
    })
    const coursesOf = (node: RoadmapNode): Set<string> => {
      const out = new Set<string>()
      for (const link of node.links ?? [])
        if (link.published && link.kind !== 'roadmap')
          out.add(link.ref.split('/')[0])
      return out
    }
    for (const { node, stage } of nodes.values()) {
      const item = backlink(node, stage)
      const lessonKeys = new Set<string>()
      for (const link of node.links ?? []) {
        if (!link.published || link.kind === 'roadmap') continue
        push(index.courses, link.ref.split('/')[0], item)
        if (link.kind === 'lesson' || link.kind === 'chapter')
          for (const key of link.lessonKeys ?? []) lessonKeys.add(key)
      }
      for (const key of lessonKeys) push(index.lessons, key, item)
      // Cross-course prerequisites: required steps whose content lives elsewhere.
      const mine = coursesOf(node)
      for (const req of node.requires ?? []) {
        const other = nodes.get(req)
        if (!other) continue
        const theirs = coursesOf(other.node)
        if (![...theirs].some((c) => !mine.has(c))) continue
        const first = (other.node.links ?? []).find(
          (l) => l.published && l.href,
        )
        const pre: RoadmapPrerequisite = {
          ...backlink(other.node, other.stage),
          target: first ? { title: first.title, href: first.href! } : null,
        }
        for (const key of lessonKeys) push(index.prerequisites, key, pre)
      }
    }
  }
  return index
}

let indexCache: Map<Locale, Promise<RoadmapIndex>> = new Map()

/** Reverse index over every published roadmap of the locale (cached per build). */
export function getRoadmapIndex(locale: Locale): Promise<RoadmapIndex> {
  if (!indexCache.has(locale)) {
    indexCache.set(
      locale,
      (async () => {
        const list = await getRoadmaps(locale)
        const details = await Promise.all(
          list.map((r) => getRoadmap(locale, r.slug)),
        )
        return buildRoadmapIndex(
          locale,
          details.filter((d): d is RoadmapDetail => d !== null),
        )
      })(),
    )
  }
  return indexCache.get(locale)!
}

/** Test hook. */
export function resetRoadmapCaches(): void {
  listCache.clear()
  detailCache.clear()
  indexCache = new Map()
}
