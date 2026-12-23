import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import type { BgaTrackSearch } from "./BgaTrackSearch"
import { getWireLength } from "./getWireLength"
import { getEscapedTraceRoute, type TerminalPair } from "./getEscapedTraceRoute"
import type { BgaTrace } from "./types"

export type RoutedBranch = { pair: TerminalPair; trace: BgaTrace }

/** Reach a nearby pad directly, or share one reserved through barrel between
 * opposite surfaces. Never move a drill or trade more wire for fewer vias. */
export function shortenTerminalEscapes(
  { pair, trace }: RoutedBranch,
  { copper, search }: { copper: BgaRoutingCopper; search: BgaTrackSearch },
): void {
  const { start, end } = pair
  if (start.viaSite === undefined || end.viaSite === undefined) return
  const sameLayer = start.point.layer === end.point.layer
  const vias = trace.route.filter((p) => p.route_type === "via")
  if (vias.length <= (sameLayer ? 0 : 1)) return

  const { grid } = copper
  let best = trace.route
  for (const pad of sameLayer ? [start] : [start, end]) {
    const layer = Math.floor(pad.cell / grid.layerSize)
    const targetSite = pad === start ? end.viaSite : start.viaSite
    // The trunk can already leave a reservation unused.
    if (!sameLayer && !vias.some((via) => grid.getCell(via, 0) === targetSite))
      continue
    const path = search.findSurfacePath({
      start: pad.cell,
      end: sameLayer ? end.cell : layer * grid.layerSize + targetSite,
      width: pad.width,
      owner: pad.owner,
    })
    if (!path) continue
    // Retain the opposite approach only when it leads to the shared via.
    const candidate = getEscapedTraceRoute(
      {
        ...pair,
        start: pad === start ? { ...start, path: [start.cell] } : start,
        end: sameLayer || pad === end ? { ...end, path: [end.cell] } : end,
        path: pad === start ? path : path.toReversed(),
      },
      copper,
    )
    if (getWireLength(candidate) <= getWireLength(best)) best = candidate
  }
  if (best === trace.route) return
  trace.route = best
  copper.markRoute(best, start.owner)
}
