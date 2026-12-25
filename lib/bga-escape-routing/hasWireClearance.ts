import { type BgaRoutingCopper, geometryTolerance } from "./BgaRoutingCopper"
import { getLayerIndex } from "./routingLayers"
import type { BgaTrace } from "./types"

/** Check the final wire centerlines in board-world mm, including off-grid
 * pad endpoints. The closest approach can fall between two clear grid cells. */
export function hasWireClearance(
  { route, owner }: { route: BgaTrace["route"]; owner: number },
  copper: BgaRoutingCopper,
): boolean {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!
    const b = route[i]!
    if (a.route_type !== "wire" || b.route_type !== "wire") continue
    const layer = getLayerIndex(a.layer, copper.grid.layerCount)
    const radius = Math.max(a.width, b.width) / 2
    const minX = Math.min(a.x, b.x) - radius
    const maxX = Math.max(a.x, b.x) + radius
    const minY = Math.min(a.y, b.y) - radius
    const maxY = Math.max(a.y, b.y) + radius
    for (const primitive of copper.primitivesByLayer[layer]!) {
      if (primitive.owner === owner) continue
      const { bounds, wireClearance } = primitive
      if (
        bounds.minX > maxX + wireClearance ||
        bounds.maxX < minX - wireClearance ||
        bounds.minY > maxY + wireClearance ||
        bounds.maxY < minY - wireClearance
      )
        continue
      if (
        primitive.segmentDistance(a, b) <
        radius + wireClearance - geometryTolerance
      )
        return false
    }
  }
  return true
}
