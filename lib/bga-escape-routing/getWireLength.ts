import type { BgaTrace } from "./types"

/** Planar wire length in board-world mm. Layer changes have zero XY span. */
export function getWireLength(route: BgaTrace["route"]): number {
  let length = 0
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!
    const b = route[i]!
    length += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return length
}
