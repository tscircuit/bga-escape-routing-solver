import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import type { BgaTrackSearch } from "./BgaTrackSearch"
import { hasWireClearance } from "./hasWireClearance"
import { getRouteMetrics } from "./getRouteMetrics"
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
  // Try the approach to a fixed barrel first. Sharing a newly reserved
  // site instead would still leave the fixed barrel on the board.
  const pads = sameLayer ? [start] : [start, end]
  const reusable = copper.getReusableViaSites(start.owner)
  const preferFixed = reusable.has(start.viaSite) !== reusable.has(end.viaSite)
  if (preferFixed && reusable.has(start.viaSite)) pads.reverse()
  let best = trace.route
  let metrics = getRouteMetrics(best)
  for (const pad of pads) {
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
        start:
          pad === start
            ? { ...start, viaSite: undefined, path: [start.cell] }
            : start,
        end:
          sameLayer || pad === end
            ? { ...end, viaSite: undefined, path: [end.cell] }
            : end,
        path: pad === start ? path : path.toReversed(),
      },
      copper,
    )
    const next = getRouteMetrics(candidate)
    if (next.length > metrics.length + 1e-9 || next.bends > metrics.bends)
      continue
    if (!hasWireClearance({ route: candidate, owner: start.owner }, copper))
      continue
    best = candidate
    metrics = next
    if (preferFixed && reusable.has(targetSite)) break
  }
  if (best === trace.route) return
  trace.route = best
  copper.markRoute(best, start.owner)
}
