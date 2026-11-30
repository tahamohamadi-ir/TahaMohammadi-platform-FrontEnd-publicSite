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

/** Number in the page's script (Persian digits on /fa/). */
export function num(n: number): string {
  try {
    return new Intl.NumberFormat(
      document.documentElement.lang === 'fa' ? 'fa-IR' : 'en',
      { maximumFractionDigits: 2 },
    ).format(n)
  } catch {
    return String(n)
  }
}
