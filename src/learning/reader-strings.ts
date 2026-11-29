/** Page-level interface copy for widgets (rendered once as #lx-strings). */
export type Strings = Record<string, string>

let cache: Strings | null = null

export function strings(): Strings {
  if (cache) return cache
  try {
    cache = JSON.parse(
      document.getElementById('lx-strings')?.textContent ?? '{}',
    ) as Strings
  } catch {
    cache = {}
  }
  return cache
}

export function fmt(
  template: string,
  values: Record<string, string | number>,
): string {
  return (template ?? '').replace(/\{(\w+)\}/g, (_, k: string) =>
    String(values[k] ?? ''),
  )
}
