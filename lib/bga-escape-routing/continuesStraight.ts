import type { BgaWire } from "./types"

export function continuesStraight([a, b, c]: [
  BgaWire,
  BgaWire,
  BgaWire,
]): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const nextDx = c.x - b.x
  const nextDy = c.y - b.y
  return (
    Math.abs(dx * nextDy - dy * nextDx) < 1e-9 && dx * nextDx + dy * nextDy > 0
  )
}
