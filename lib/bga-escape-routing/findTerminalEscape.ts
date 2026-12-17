import FlatQueue from "flatqueue"
import type { BgaConnectionPoint, BgaTerminalId } from "./types"
import { cellsPerBallPitch, gridNeighbors } from "./BgaRoutingGrid"
import type { BgaRoutingCopper } from "./BgaRoutingCopper"

export type RoutingTerminal = {
  point: BgaConnectionPoint & { layer: string }
  owner: number
  width: number
  terminalId: BgaTerminalId
  cell: number
}

export type TerminalEscape = { path: number[]; viaSite: number }
type EscapeSearch = { terminal: RoutingTerminal; countSites: boolean }
export type EscapeSites = {
  count: number
  distance: number
  escape?: TerminalEscape
}

/** Count nearby via sites before reserving the most constrained pads first. */
export function findTerminalEscape(
  { terminal, countSites }: EscapeSearch,
  copper: BgaRoutingCopper,
): EscapeSites {
  const { grid } = copper
  const wireMask = copper.wires.get(terminal.width)!
  const origin = terminal.cell
  if (wireMask[origin] !== 0 && wireMask[origin] !== terminal.owner) {
    return { count: 0, distance: Infinity }
  }
  const costs = new Map<number, number>([[origin, 0]])
  const parents = new Map<number, number>()
  const frontier = new FlatQueue<{ cell: number; cost: number }>()
  frontier.push({ cell: origin, cost: 0 }, 0)
  let count = 0
  let distance = Infinity
  // Keep newly placed vias local; an existing owned barrel may need a longer approach.
  const maxSteps = 3 * cellsPerBallPitch
  const ownedViaSites = copper.getReusableViaSites(terminal.owner)
  while (frontier.length > 0) {
    const { cell, cost } = frontier.pop()!
    if (cost !== costs.get(cell)) continue
    const viaSite = cell % grid.layerSize
    if (
      (cost <= maxSteps || ownedViaSites.has(viaSite)) &&
      copper.canPlaceVia(viaSite, terminal.owner)
    ) {
      count++
      distance = Math.min(distance, cost)
      if (!countSites) {
        const path = [cell]
        while (parents.has(path[path.length - 1]!)) {
          path.push(parents.get(path[path.length - 1]!)!)
        }
        return {
          count,
          distance,
          escape: { path: path.reverse(), viaSite: cell % grid.layerSize },
        }
      }
      // Additional sites cannot make an already unconstrained terminal scarce.
      if (count === 128) break
    }
    const col = cell % grid.columns
    const row = Math.floor(cell / grid.columns) % grid.rows
    for (const [dx, dy] of gridNeighbors) {
      const x = col + dx
      const y = row + dy
      if (x < 0 || x >= grid.columns || y < 0 || y >= grid.rows) continue
      const neighbor = cell + dx + dy * grid.columns
      const owner = wireMask[neighbor]
      if (owner !== 0 && owner !== terminal.owner) continue
      const nextCost = cost + (dx && dy ? Math.SQRT2 : 1)
      if (
        (nextCost > maxSteps && ownedViaSites.size === 0) ||
        nextCost >= (costs.get(neighbor) ?? Infinity)
      )
        continue
      costs.set(neighbor, nextCost)
      parents.set(neighbor, cell)
      // Equal-cost candidates use board X, then board Y, independent of heap order.
      const priority = nextCost + ((x * grid.rows + y) / grid.layerSize) * 1e-9
      frontier.push({ cell: neighbor, cost: nextCost }, priority)
    }
  }
  return { count, distance }
}

/** Prove a same-layer grid continuation to another terminal or a legal barrel.
 * Grid sites follow board-world XY in mm (+X right, +Y up); the layer is fixed.
 */
export function hasSurfaceRoutingAccess(
  terminal: RoutingTerminal,
  copper: BgaRoutingCopper,
): boolean {
  const { grid } = copper
  const layerOffset = terminal.cell - (terminal.cell % grid.layerSize)
  const layer = layerOffset / grid.layerSize
  const wireMask = copper.wires.get(terminal.width)!
  const surfaceTargets = new Set(
    copper.board.connections[terminal.owner - 1]!.pointsToConnect.filter(
      (point) =>
        point.layer === terminal.point.layer &&
        (point.pcb_port_id ?? point.pointId) !== terminal.terminalId,
    ).map((point) => grid.getCell(point, layer)! % grid.layerSize),
  )
  const pending = [terminal.cell % grid.layerSize]
  const visited = new Uint8Array(grid.layerSize)
  visited[pending[0]!] = 1
  for (let index = 0; index < pending.length; index++) {
    const site = pending[index]!
    if (surfaceTargets.has(site) || copper.canPlaceVia(site, terminal.owner))
      return true
    const column = site % grid.columns
    const row = Math.floor(site / grid.columns)
    for (const [dx, dy] of gridNeighbors) {
      if (
        column + dx < 0 ||
        column + dx >= grid.columns ||
        row + dy < 0 ||
        row + dy >= grid.rows
      )
        continue
      const neighbor = site + dx + dy * grid.columns
      if (visited[neighbor]) continue
      visited[neighbor] = 1
      const owner = wireMask[layerOffset + neighbor]!
      if (owner === 0 || owner === terminal.owner) pending.push(neighbor)
    }
  }
  return false
}
