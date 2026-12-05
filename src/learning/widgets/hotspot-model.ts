/** Hotspot geometry (Learning v2 P6-05). */
/** Point-in-polygon (even-odd), coordinates in percent. */
export function inside(x: number, y: number, pts: [number, number][]): boolean {
  let hit = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      hit = !hit
  }
  return hit
}
