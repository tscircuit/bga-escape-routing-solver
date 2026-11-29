import type { BgaConnection, BgaConnectionName, BgaTerminalId } from "./types"
import type { BgaRoutingGrid } from "./BgaRoutingGrid"
import type { EscapedTerminal, TerminalPair } from "./getEscapedTraceRoute"

type PairingInput = {
  terminals: EscapedTerminal[]
  pointPairs: BgaConnection[]
}

/** Orient the given point pairs away from their first terminal, shortest available branch first. */
export function getEscapedTerminalPairs(
  { terminals, pointPairs }: PairingInput,
  grid: BgaRoutingGrid,
): TerminalPair[] | undefined {
  if (!terminals.length || pointPairs.length !== terminals.length - 1) return
  const terminalIdByAlias: Record<BgaTerminalId, BgaTerminalId> = {}
  for (const terminal of terminals) {
    terminalIdByAlias[terminal.terminalId] = terminal.terminalId
    if (terminal.point.pcb_port_id) {
      terminalIdByAlias[terminal.point.pcb_port_id] = terminal.terminalId
    }
    if (terminal.point.pointId) {
      terminalIdByAlias[terminal.point.pointId] = terminal.terminalId
    }
  }
  const connectionNameByTerminalPair: Record<
    BgaTerminalId,
    Record<BgaTerminalId, BgaConnectionName>
  > = {}
  for (const pair of pointPairs) {
    const [first, second] = pair.pointsToConnect
    if (!first || !second || pair.pointsToConnect.length !== 2) return
    const start =
      (first.pcb_port_id ? terminalIdByAlias[first.pcb_port_id] : null) ??
      (first.pointId ? terminalIdByAlias[first.pointId] : null)
    const end =
      (second.pcb_port_id ? terminalIdByAlias[second.pcb_port_id] : null) ??
      (second.pointId ? terminalIdByAlias[second.pointId] : null)
    if (!start || !end || start === end) return
    connectionNameByTerminalPair[start] ??= {}
    connectionNameByTerminalPair[end] ??= {}
    connectionNameByTerminalPair[start][end] = pair.name
    connectionNameByTerminalPair[end][start] = pair.name
  }
  const routed = new Set([terminals[0]!])
  const branches: TerminalPair[] = []
  while (routed.size < terminals.length) {
    let shortest = Infinity
    let next: TerminalPair | undefined
    for (const start of routed) {
      const first = grid.getPoint(start.viaSite)
      for (const end of terminals) {
        if (routed.has(end)) continue
        const connectionName =
          connectionNameByTerminalPair[start.terminalId]?.[end.terminalId]
        if (!connectionName) continue
        const last = grid.getPoint(end.viaSite)
        const distance = Math.hypot(first.x - last.x, first.y - last.y)
        if (distance >= shortest) continue
        next = { start, end, connectionName }
        shortest = distance
      }
    }
    if (!next) return
    branches.push(next)
    routed.add(next.end)
  }
  return branches
}
