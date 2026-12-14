export function atlasHref(href?: string): string | undefined {
  return href?.replace(/^\/(fa|en)\/about\/about\/$/, '/$1/about/')
}
