/** Pure part of <lx-pylab>: what the lab runner may tell the lesson page. */

export type LabMessage =
  | { type: 'ready' }
  | { type: 'status'; id: string; stage: 'loading' | 'running' }
  | { type: 'out'; id: string; stream: 'stdout' | 'stderr'; text: string }
  | { type: 'done'; id: string; ok: boolean; ms: number; truncated: boolean }
  | { type: 'stopped'; id: string; reason: 'user' | 'timeout' | 'crash' }

const oneOf = <T extends string>(v: unknown, all: readonly T[]): v is T =>
  all.includes(v as T)

export function parseLabMessage(data: unknown): LabMessage | null {
  if (!data || typeof data !== 'object') return null
  const m = data as Record<string, unknown>
  if (m.v !== 1) return null
  if (m.type === 'ready') return { type: 'ready' }
  const id = m.id
  if (typeof id !== 'string') return null
  if (m.type === 'status' && oneOf(m.stage, ['loading', 'running']))
    return { type: 'status', id, stage: m.stage }
  if (
    m.type === 'out' &&
    oneOf(m.stream, ['stdout', 'stderr']) &&
    typeof m.text === 'string'
  )
    return { type: 'out', id, stream: m.stream, text: m.text }
  if (m.type === 'done')
    return {
      type: 'done',
      id,
      ok: m.ok === true,
      ms: Number(m.ms) || 0,
      truncated: m.truncated === true,
    }
  if (m.type === 'stopped' && oneOf(m.reason, ['user', 'timeout', 'crash']))
    return { type: 'stopped', id, reason: m.reason }
  return null
}

/** The origin of a configured lab URL, or '' when the lab is switched off. */
export function labOrigin(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.origin
      : ''
  } catch {
    return ''
  }
}
