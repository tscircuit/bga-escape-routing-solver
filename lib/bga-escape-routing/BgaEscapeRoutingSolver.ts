import { BaseSolver } from "@tscircuit/solver-utils"
import type { GraphicsObject } from "graphics-debug"
import type {
  BgaConnection,
  BgaTrace,
  BgaEscapeRoutingSolverInput,
} from "./types"
import { getLayerIndex } from "./routingLayers"
import { getBgaRoutingGraphics } from "./getBgaRoutingGraphics"
import { BgaRoutingCopper } from "./BgaRoutingCopper"
import { BgaRoutingGrid } from "./BgaRoutingGrid"
import {
  shortenTerminalEscapes,
  type RoutedBranch,
} from "./shortenTerminalEscapes"
import { simplifyBgaStaircases } from "./simplifyBgaStaircases"
import { BgaTrackSearch } from "./BgaTrackSearch"
import {
  findTerminalEscape,
  type RoutingTerminal,
  type EscapeSites,
  type TerminalEscape,
} from "./findTerminalEscape"
import { hasSurfaceRoutingAccess } from "./hasSurfaceRoutingAccess"
import { getEscapedTerminalPairs } from "./getEscapedTerminalPairs"
import {
  getEscapedTraceRoute,
  getReservedEscapeRoute,
  type TerminalPair,
} from "./getEscapedTraceRoute"

type BgaRoutingInput = Omit<BgaEscapeRoutingSolverInput, "pointPairs"> & {
  pointPairs?: BgaConnection[]
}

type Net = {
  connection: BgaConnection
  pointPairs?: BgaConnection[]
  terminals: RoutingTerminal[]
  span: number
}
type RoutingFailure =
  | "grid_budget"
  | "terminal_outside_grid"
  | "no_via_site"
  | "incomplete_point_pairs"
  | "no_path"
  | "frontier_limit"
type RoutingStage =
  "count_escape_sites" | "reserve_escapes" | "route_connections"

/** Plan narrow BGA surface escapes before the interconnect competes for through-via sites. */
export class BgaEscapeRoutingSolver extends BaseSolver {
  private copper!: BgaRoutingCopper
  private nets: Net[] = []
  private terminals: RoutingTerminal[] = []
  private readonly sites = new Map<RoutingTerminal, EscapeSites>()
  private readonly escapes = new Map<
    RoutingTerminal,
    RoutingTerminal & TerminalEscape
  >()
  private stage: RoutingStage = "count_escape_sites"
  private terminalIndex = 0
  private netIndex = 0
  private pairs: TerminalPair[] = []
  private pairIndex = 0
  failure?: RoutingFailure
  private search!: BgaTrackSearch
  private readonly branches: RoutedBranch[] = []
  private nextBranchToShorten = 0
  private nextBranchToSimplify = 0
  private blockedNets: Net[] = []
  private readonly promotedNets = new Set<Net>()

  constructor(private readonly input: BgaRoutingInput) {
    super()
    this.updateRoutingStats()
  }

  private updateRoutingStats(): void {
    this.stats = {
      stage: this.stage,
      countedTerminals: this.sites.size,
      reservedEscapes: this.escapes.size,
      routedPointPairs: this.branches.length,
      promotedNets: this.promotedNets.size,
    }
  }

  /** Reserve all terminal escapes before selecting this routing strategy. */
  prepareEscapes(): boolean {
    while (!this.failed && this.stage !== "route_connections") {
      this.step()
    }
    return !this.failed
  }

  override _setup(): void {
    const { board } = this.input
    const grid = new BgaRoutingGrid(this.input)
    if (!grid.fitsMemoryBudget()) {
      this.failure = "grid_budget"
      this.failed = true
      const dimensions = [grid.columns, grid.rows, grid.layerCount].join(" × ")
      this.error = `BGA grid exceeds the available routing area or memory budget (${dimensions})`
      return
    }
    for (const [index, connection] of board.connections.entries()) {
      let span = 0
      const width = grid.widthByConnectionName.get(connection.name)!
      const terminals: RoutingTerminal[] = []
      for (const [pointIndex, point] of connection.pointsToConnect.entries()) {
        const terminalId = point.pcb_port_id ?? point.pointId
        if (
          !terminalId ||
          (point.layer !== "top" && point.layer !== "bottom")
        ) {
          throw new Error(
            `Expected a surface pad terminal for ${connection.name}`,
          )
        }
        const z = getLayerIndex(point.layer, board.layerCount)
        const cell = grid.getCell(point, z)
        if (cell === undefined) {
          this.failure = "terminal_outside_grid"
          this.failed = true
          this.error = `BGA terminal ${terminalId} is outside the board-edge routing margin`
          return
        }
        const previous = connection.pointsToConnect[pointIndex - 1]
        if (previous)
          span += Math.hypot(point.x - previous.x, point.y - previous.y)
        terminals.push({
          point: { ...point, layer: point.layer },
          owner: index + 1,
          width,
          terminalId,
          cell,
        })
      }
      const pointPairs = this.input.pointPairs?.filter(
        (pair) =>
          pair.name === connection.name ||
          pair.rootConnectionName === connection.name ||
          pair.__rootConnectionNames?.includes(connection.name),
      )
      this.nets.push({ connection, pointPairs, terminals, span })
      this.terminals.push(...terminals)
    }
    this.nets.sort((a, b) => a.span - b.span)
    this.copper = new BgaRoutingCopper(grid, board)
    this.search = new BgaTrackSearch(this.copper)
    if (this.input.terminalRouting === "start_on_pad") {
      this.terminals = this.terminals.filter((terminal) => {
        const padLayer = getLayerIndex(terminal.point.layer, grid.layerCount)
        const cellOwner = this.copper.wires.get(terminal.width)![terminal.cell]
        return (
          !grid.signalLayers.includes(padLayer) ||
          (cellOwner !== 0 && cellOwner !== terminal.owner)
        )
      })
      if (!this.terminals.length) this.stage = "route_connections"
    }
  }

  override _step(): void {
    if (this.stage !== "route_connections") {
      this.planNextTerminal()
      this.updateRoutingStats()
      return
    }
    const net = this.nets[this.netIndex]
    if (!net) {
      if (this.blockedNets.length > 0) {
        this.restartWithBlockedNetsFirst()
        return
      }
      // Only shorten escapes after every net has a legal route.
      if (
        this.escapes.size &&
        this.nextBranchToShorten < this.branches.length
      ) {
        shortenTerminalEscapes(this.branches[this.nextBranchToShorten++]!, {
          copper: this.copper,
          search: this.search,
        })
        return
      }
      // Finish all via choices before moving any bends.
      const branch = this.branches[this.nextBranchToSimplify++]
      if (branch) simplifyBgaStaircases(branch, this.copper)
      else {
        this.reserveFixedTraceIds()
        this.solved = true
      }
      return
    }
    if (this.pairs.length === 0) {
      const pairs = getEscapedTerminalPairs(
        {
          terminals: net.terminals.map((terminal) =>
            this.sites.has(terminal)
              ? this.escapes.get(terminal)!
              : { ...terminal, path: [terminal.cell] },
          ),
          pointPairs: net.pointPairs,
          connectionName: net.connection.name,
          fixedTraces: this.input.board.fixedTraces,
        },
        this.copper.grid,
      )
      if (!pairs) {
        this.failure = "incomplete_point_pairs"
        this.failed = true
        this.error = `Point pairs do not span all BGA terminals for ${net.connection.name}`
        return
      }
      if (!pairs.length) {
        this.netIndex++
        this.updateRoutingStats()
        return
      }
      this.pairs = pairs
    }
    const pair = this.pairs[this.pairIndex]!
    const { grid } = this.copper
    if (!this.search.active) {
      // Spread reserved through-via escapes across the inner signal layers.
      // A track that starts on a pad uses its actual surface cell.
      const layer =
        grid.innerSignalLayers[this.netIndex % grid.innerSignalLayers.length]!
      const layerOffset = layer * grid.layerSize
      this.search.start({
        start:
          pair.start.viaSite === undefined
            ? pair.start.cell
            : layerOffset + pair.start.viaSite,
        end:
          pair.end.viaSite === undefined
            ? pair.end.cell
            : layerOffset + pair.end.viaSite,
        startViaSite: pair.start.viaSite,
        endViaSite: pair.end.viaSite,
        owner: pair.start.owner,
        width: pair.start.width,
      })
    }
    this.search.step()
    // Only copper of nets routed earlier in this pass can be taken back.
    const hasEarlierRoutes = this.branches.length > this.pairIndex
    if (
      this.search.failure === "no_path" &&
      hasEarlierRoutes &&
      !this.promotedNets.has(net)
    ) {
      this.setBlockedNetAside(net)
      return
    }
    if (this.search.failure) {
      this.failure = this.search.failure
      this.failed = true
      const terminals = `${pair.start.terminalId} to ${pair.end.terminalId}`
      this.error = `BGA track search ${this.failure} for ${pair.connectionName} (${terminals})`
      return
    }
    if (!this.search.path) return
    const trace = {
      type: "pcb_trace" as const,
      pcb_trace_id: `bga_${net.connection.name}_${this.pairIndex}`,
      connection_name: pair.connectionName,
      connectsTo: [pair.start.terminalId, pair.end.terminalId],
      source_trace_id: net.connection.source_trace_id ?? net.connection.name,
      route: getEscapedTraceRoute(
        { ...pair, path: this.search.path },
        this.copper,
      ),
    }
    this.branches.push({ trace, pair })
    this.updateRoutingStats()
    this.pairIndex++
    if (this.pairIndex < this.pairs.length) return
    for (const { trace } of this.branches.slice(-this.pairs.length)) {
      this.copper.markRoute(trace.route, pair.start.owner)
    }
    this.pairIndex = 0
    this.pairs = []
    this.netIndex++
  }

  /** Shorter nets route first and may close every path of a longer net. That
   * net waits while the pass routes the remaining nets. The branches it routed
   * in this pass were not yet marked on the copper. */
  private setBlockedNetAside(net: Net): void {
    this.blockedNets.push(net)
    this.branches.length -= this.pairIndex
    this.pairIndex = 0
    this.pairs = []
    this.netIndex++
    this.updateRoutingStats()
  }

  /** Routes again with the nets blocked in this pass first, on copper holding
   * only the fixed board and the reserved escapes. Each net is promoted once,
   * so the restarts end; a promoted net that finds no path fails. */
  private restartWithBlockedNetsFirst(): void {
    const blockedNets = this.blockedNets
    for (const net of blockedNets) this.promotedNets.add(net)
    this.nets = [
      ...blockedNets,
      ...this.nets.filter((net) => !blockedNets.includes(net)),
    ]
    this.blockedNets = []
    this.copper.markBoard()
    for (const escape of this.escapes.values()) {
      this.copper.markRoute(
        getReservedEscapeRoute(escape, this.copper),
        escape.owner,
      )
    }
    this.branches.length = 0
    this.netIndex = 0
    this.updateRoutingStats()
  }

  private planNextTerminal(): void {
    const terminal = this.terminals[this.terminalIndex]!
    const countSites = this.stage === "count_escape_sites"
    const sites = findTerminalEscape({ terminal, countSites }, this.copper)
    const { grid } = this.copper
    const padLayer = getLayerIndex(terminal.point.layer, grid.layerCount)
    const cellOwner = this.copper.wires.get(terminal.width)![terminal.cell]
    const canStartOnPad =
      grid.signalLayers.includes(padLayer) &&
      (cellOwner === 0 || cellOwner === terminal.owner) &&
      (sites.count > 0 || hasSurfaceRoutingAccess(terminal, this.copper))
    if (!sites.count && !canStartOnPad) {
      this.failure = "no_via_site"
      this.error = `No clear through-via escape for ${terminal.terminalId}`
      this.failed = true
      return
    }
    if (!sites.count) {
      // A clear pad on a permitted signal layer is already a routing start.
      // It needs no drill when the manufactured copper blocks local via sites.
      this.sites.delete(terminal)
    } else if (countSites) {
      this.sites.set(terminal, sites)
    } else {
      const escaped = { ...terminal, ...sites.escape! }
      this.escapes.set(terminal, escaped)
      this.copper.markRoute(
        getReservedEscapeRoute(escaped, this.copper),
        terminal.owner,
      )
    }
    this.terminalIndex++
    if (this.terminalIndex < this.terminals.length) return
    this.terminalIndex = 0
    if (countSites) {
      // Via reservations are a joint plan. If any pad needs surface access,
      // keep every permitted surface open instead of fencing it with the
      // other pads' provisional barrels.
      if (this.sites.size < this.terminals.length) {
        for (const pad of this.terminals) {
          const layer = getLayerIndex(pad.point.layer, grid.layerCount)
          const owner = this.copper.wires.get(pad.width)![pad.cell]
          if (
            grid.signalLayers.includes(layer) &&
            (owner === 0 || owner === pad.owner)
          )
            this.sites.delete(pad)
        }
      }
      this.terminals = this.terminals.filter((pad) => this.sites.has(pad))
      if (!this.terminals.length) {
        this.stage = "route_connections"
        return
      }
      this.terminals.sort((a, b) => {
        const first = this.sites.get(a)!
        const second = this.sites.get(b)!
        const byScarcity =
          first.count - second.count || second.distance - first.distance
        if (byScarcity || a.terminalId === b.terminalId) return byScarcity
        return a.terminalId < b.terminalId ? -1 : 1
      })
      this.stage = "reserve_escapes"
    } else {
      this.stage = "route_connections"
    }
  }

  /** A partial reroute can supply our own earlier branches as fixed copper.
   * Resolve collisions only on the final pass, after any routing restarts. */
  private reserveFixedTraceIds(): void {
    const usedIds = new Set(
      this.input.board.fixedTraces.map((trace) => trace.pcb_trace_id),
    )
    for (const { trace } of this.branches) {
      const baseId = trace.pcb_trace_id
      let revision = 1
      while (usedIds.has(trace.pcb_trace_id)) {
        trace.pcb_trace_id = `${baseId}_r${revision++}`
      }
      usedIds.add(trace.pcb_trace_id)
    }
  }

  override getOutput(): BgaTrace[] {
    if (!this.solved) throw new Error("BGA escape routing has not completed")
    return this.branches.map(({ trace }) => trace)
  }

  override getConstructorParams(): [BgaRoutingInput] {
    return [this.input]
  }

  computeProgress(): number {
    if (this.solved) return 1
    const total =
      2 * this.terminals.length +
      (this.input.pointPairs?.length ??
        this.input.board.connections.reduce(
          (total, connection) => total + connection.pointsToConnect.length - 1,
          0,
        ))
    return total
      ? (this.sites.size + this.escapes.size + this.branches.length) / total
      : 0
  }

  override visualize(): GraphicsObject {
    return getBgaRoutingGraphics({
      board: this.input.board,
      countedTerminals: this.stage === "route_connections" ? [] : this.sites,
      reservedEscapes: this.solved
        ? []
        : Array.from(this.escapes.values(), (escape) => ({
            terminalId: escape.terminalId,
            route: getReservedEscapeRoute(escape, this.copper),
          })),
      routes: this.branches.map(({ trace }) => trace),
    })
  }
}
