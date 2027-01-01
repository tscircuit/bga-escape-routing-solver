import { hasWireClearance } from "./hasWireClearance"
import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import { getLayerIndex } from "./routingLayers"
import type { BgaWire } from "./types"

/** The two middle legs run between interior grid points, in board-world mm. */
export function isBgaWireSegmentClear(
  { from, to, owner }: { from: BgaWire; to: BgaWire; owner: number },
  copper: BgaRoutingCopper,
): boolean {
  if (from.layer !== to.layer) return false
  const { grid, wires } = copper
  const z = getLayerIndex(from.layer, grid.layerCount)
  const first = grid.getCell(from, z)
  const last = grid.getCell(to, z)
  if (first === undefined || last === undefined) return false
  const dx = (last % grid.columns) - (first % grid.columns)
  const dy = Math.floor(last / grid.columns) - Math.floor(first / grid.columns)
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return false
  // Follow the same eight grid directions and width-specific mask as BgaTrackSearch.
  const stride = Math.sign(dx) + Math.sign(dy) * grid.columns
  const mask = wires.get(from.width)
  if (!mask) return false
  for (let cell = first; ; cell += stride) {
    if (mask[cell] !== 0 && mask[cell] !== owner) return false
    if (cell === last) break
  }
  return hasWireClearance({ route: [from, to], owner }, copper)
}
