import type { BgaTrace } from "./types"

/** Planar wire length in board-world mm and direction changes on each layer. */
export function getRouteMetrics(route: BgaTrace["route"]): {
  length: number
  bends: number
} {
  let length = 0
  let bends = 0
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!
    const b = route[i]!
    if (a.route_type !== "wire" || b.route_type !== "wire") continue
    const dx = b.x - a.x
    const dy = b.y - a.y
    length += Math.hypot(dx, dy)
    const c = route[i + 1]
    if (c?.route_type !== "wire") continue
    const nextDx = c.x - b.x
    const nextDy = c.y - b.y
    if (
      Math.abs(dx * nextDy - dy * nextDx) > 1e-9 ||
      dx * nextDx + dy * nextDy < 0
    )
      bends++
  }
  return { length, bends }
}
