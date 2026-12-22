import { gridNeighbors } from "./BgaRoutingGrid"
import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import type { RoutingTerminal } from "./findTerminalEscape"

/** Visit reachable board-world XY sites in mm (+X right, +Y up) on the terminal layer. */
export function* reachableSurfaceSites(
  terminal: RoutingTerminal,
  copper: BgaRoutingCopper,
): Generator<number> {
  const { grid } = copper
  const layerOffset = terminal.cell - (terminal.cell % grid.layerSize)
  const wireMask = copper.wires.get(terminal.width)!
  const pending = [terminal.cell % grid.layerSize]
  const visited = new Uint8Array(grid.layerSize)
  visited[pending[0]!] = 1
  for (let index = 0; index < pending.length; index++) {
    const site = pending[index]!
    yield site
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
}
