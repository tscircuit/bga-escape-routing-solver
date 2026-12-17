import { BgaEscapeRoutingSolver } from "./BgaEscapeRoutingSolver"
import type { BgaEscapeRoutingSolverInput, BgaTerminalId } from "./types"

/** Qualify mutually compatible escapes using the router's actual allocation. */
export function hasLocalThroughViaEscapes(
  input: BgaEscapeRoutingSolverInput,
): boolean {
  const terminalIds = new Set<BgaTerminalId>()
  for (const connection of input.board.connections) {
    for (const point of connection.pointsToConnect) {
      const terminalId = point.pcb_port_id ?? point.pointId
      if (
        !terminalId ||
        terminalIds.has(terminalId) ||
        (point.layer !== "top" && point.layer !== "bottom")
      )
        return false
      terminalIds.add(terminalId)
    }
  }
  if (terminalIds.size === 0) return false
  const solver = new BgaEscapeRoutingSolver(input)
  return (
    solver.prepareEscapes() && solver.stats.reservedEscapes === terminalIds.size
  )
}
