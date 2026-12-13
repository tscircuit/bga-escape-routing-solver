import { BgaRoutingCopper } from "./BgaRoutingCopper"
import { BgaRoutingGrid } from "./BgaRoutingGrid"
import { findTerminalEscape, type RoutingTerminal } from "./findTerminalEscape"
import { getLayerIndex } from "./routingLayers"
import type { BgaEscapeRoutingSolverInput, BgaTerminalId } from "./types"

/** Qualify independent surface terminals before selecting through-via routing.
 * Reuse the router's native copper, grid and three-pitch escape search. */
export function hasLocalThroughViaEscapes(
  input: BgaEscapeRoutingSolverInput,
): boolean {
  const grid = new BgaRoutingGrid(input)
  if (!grid.fitsMemoryBudget()) return false
  const terminalIds = new Set<BgaTerminalId>()
  const terminals: RoutingTerminal[] = []
  for (const [index, connection] of input.board.connections.entries()) {
    for (const point of connection.pointsToConnect) {
      const terminalId = point.pcb_port_id ?? point.pointId
      if (
        !terminalId ||
        terminalIds.has(terminalId) ||
        (point.layer !== "top" && point.layer !== "bottom")
      )
        return false
      const cell = grid.getCell(
        point,
        getLayerIndex(point.layer, input.board.layerCount),
      )
      if (cell === undefined) return false
      terminalIds.add(terminalId)
      terminals.push({
        point: { ...point, layer: point.layer },
        terminalId,
        owner: index + 1,
        width: grid.widthByConnectionName.get(connection.name)!,
        cell,
      })
    }
  }
  const copper = new BgaRoutingCopper(grid, input.board)
  return terminals.every(
    (terminal) =>
      findTerminalEscape({ terminal, countSites: false }, copper).count > 0,
  )
}
