/** Badge glyphs (24×24, stroke `currentColor`). Names match the backend's BADGE_ICONS. */
const P: Record<string, string> = {
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7',
  stack: 'M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 4.5 9-4.5',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  target: 'M12 3a9 9 0 1 0 .01 0zM12 7a5 5 0 1 0 .01 0zM12 11a1 1 0 1 0 .01 0z',
  spark: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z',
  flame:
    'M12 22a7 7 0 0 0 7-7c0-4-3-6-4-9-1 3-3 4-4 2-1 2-6 4-6 7a7 7 0 0 0 7 7zM12 22a3 3 0 0 1-3-3c0-2 2-3 3-5 1 2 3 3 3 5a3 3 0 0 1-3 3z',
  compass: 'M12 3a9 9 0 1 0 .01 0zM15.5 8.5l-2 5-5 2 2-5z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 .01 0z',
  cards: 'M7 3h12v15H7zM4 6v15h12',
  matrix: 'M7 3H4v18h3M17 3h3v18h-3M9 8h1M14 8h1M9 12h1M14 12h1M9 16h1M14 16h1',
  trophy:
    'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
}

export function badgeSvg(icon: string, cls = 'lx-badge__icon'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${P[icon] ?? P.star}"/></svg>`
}
