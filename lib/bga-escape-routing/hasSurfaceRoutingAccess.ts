import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import type { RoutingTerminal } from "./findTerminalEscape"
import { reachableSurfaceSpans } from "./reachableSurfaceSpans"

/** Prove a same-layer grid continuation to another terminal or a legal barrel. */
export function hasSurfaceRoutingAccess(
  terminal: RoutingTerminal,
  copper: BgaRoutingCopper,
): boolean {
  const { grid } = copper
  const layer = Math.floor(terminal.cell / grid.layerSize)
  const surfaceTargets = new Set(
    copper.board.connections[terminal.owner - 1]!.pointsToConnect.filter(
      (point) =>
        point.layer === terminal.point.layer &&
        (point.pcb_port_id ?? point.pointId) !== terminal.terminalId,
    ).map((point) => grid.getCell(point, layer)! % grid.layerSize),
  )
  for (const [first, last] of reachableSurfaceSpans(terminal, copper)) {
    for (let site = first; site <= last; site++) {
      if (surfaceTargets.has(site) || copper.canPlaceVia(site, terminal.owner))
        return true
    }
  }
  return false
}
