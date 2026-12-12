/** Small pure helpers shared by the roadmap pages and their script (ROADMAP-V1). */

import type { RoadmapDetail, RoadmapNode } from '../roadmaps-content'

/** Lesson keys of one node (all its published internal links). */
export function nodeLessonKeys(node: RoadmapNode): string[] {
  const keys = new Set<string>()
  for (const link of node.links ?? [])
    if (link.published) for (const k of link.lessonKeys ?? []) keys.add(k)
  return [...keys]
}

/** node id -> lesson keys, for the core and choice nodes of a roadmap. */
export function coreLessonKeys(
  roadmap: RoadmapDetail,
): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const stage of roadmap.stages)
    for (const node of stage.nodes)
      if (node.importance !== 'optional') out[node.id] = nodeLessonKeys(node)
  return out
}
