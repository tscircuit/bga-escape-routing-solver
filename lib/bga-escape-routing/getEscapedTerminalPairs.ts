import type {
  BgaConnection,
  BgaConnectionName,
  BgaTerminalId,
  BgaTrace,
} from "./types"
import type { BgaRoutingGrid } from "./BgaRoutingGrid"
import type { EscapedTerminal, TerminalPair } from "./getEscapedTraceRoute"

export type FixedTerminalGroups = ReadonlyMap<
  BgaTerminalId,
  ReadonlySet<BgaTerminalId>
>

type PairingInput = {
  terminals: EscapedTerminal[]
  pointPairs?: BgaConnection[]
  connectionName?: BgaConnectionName
  fixedGroups: FixedTerminalGroups
}

/** Supplied copper joins physical terminals before any new branch is routed. */
export function getFixedTerminalGroups(
  traces: readonly BgaTrace[],
): FixedTerminalGroups {
  const groups = new Map<BgaTerminalId, Set<BgaTerminalId>>()
  for (const trace of traces) {
    const connected = new Set<BgaTerminalId>()
    for (const id of [trace.pcb_trace_id, ...(trace.connectsTo ?? [])]) {
      connected.add(id)
      for (const other of groups.get(id) ?? []) connected.add(other)
    }
    for (const id of connected) groups.set(id, connected)
  }
  return groups
}

/** Build an outward tree, retaining supplied pair edges when present. */
export function getEscapedTerminalPairs(
  { terminals, pointPairs, fixedGroups, connectionName: netName }: PairingInput,
  grid: BgaRoutingGrid,
): TerminalPair[] | undefined {
  const components = new Set(
    terminals.map(
      (terminal) => fixedGroups.get(terminal.terminalId) ?? terminal.terminalId,
    ),
  )
  if (
    !terminals.length ||
    (pointPairs && pointPairs.length !== components.size - 1)
  )
    return
  const connectionNameByTerminalPair = new Map<
    BgaTerminalId,
    Map<BgaTerminalId, BgaConnectionName>
  >()
  for (const pair of pointPairs ?? []) {
    const [first, second] = pair.pointsToConnect
    const start = first?.pcb_port_id ?? first?.pointId
    const end = second?.pcb_port_id ?? second?.pointId
    if (!start || !end || pair.pointsToConnect.length !== 2) return
    if (!connectionNameByTerminalPair.has(start))
      connectionNameByTerminalPair.set(start, new Map())
    if (!connectionNameByTerminalPair.has(end))
      connectionNameByTerminalPair.set(end, new Map())
    connectionNameByTerminalPair.get(start)!.set(end, pair.name)
    connectionNameByTerminalPair.get(end)!.set(start, pair.name)
  }
  const firstTerminal = terminals[0]!
  const initialGroup = fixedGroups.get(firstTerminal.terminalId)
  const routed = new Set(
    terminals.filter(
      (terminal) =>
        terminal === firstTerminal || initialGroup?.has(terminal.terminalId),
    ),
  )
  const branches: TerminalPair[] = []
  while (routed.size < terminals.length) {
    let shortest = Infinity
    let next: TerminalPair | undefined
    for (const start of routed) {
      const first = grid.getPoint(start.viaSite ?? start.cell)
      for (const end of terminals) {
        if (routed.has(end)) continue
        let connectionName = netName
        if (pointPairs)
          connectionName = connectionNameByTerminalPair
            .get(start.terminalId)
            ?.get(end.terminalId)
        if (!connectionName) continue
        const last = grid.getPoint(end.viaSite ?? end.cell)
        const distance = Math.hypot(first.x - last.x, first.y - last.y)
        if (distance >= shortest) continue
        next = { start, end, connectionName }
        shortest = distance
      }
    }
    if (!next) return
    branches.push(next)
    const joinedGroup = fixedGroups.get(next.end.terminalId)
    for (const terminal of terminals)
      if (terminal === next.end || joinedGroup?.has(terminal.terminalId))
        routed.add(terminal)
  }
  return branches
}
