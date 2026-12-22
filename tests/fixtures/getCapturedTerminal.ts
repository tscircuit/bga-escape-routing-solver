import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import type { BgaEscapeRoutingSolverInput, BgaTerminalId } from "lib"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import type { RoutingTerminal } from "lib/bga-escape-routing/findTerminalEscape"
import { getLayerIndex } from "lib/bga-escape-routing/routingLayers"

export function getCapturedTerminal(
  fixture: string,
  terminalId: BgaTerminalId,
): { terminal: RoutingTerminal; copper: BgaRoutingCopper } {
  const input = JSON.parse(
    gunzipSync(readFileSync(new URL(fixture, import.meta.url))).toString(),
  ) as BgaEscapeRoutingSolverInput
  const grid = new BgaRoutingGrid(input)
  for (const [index, connection] of input.board.connections.entries()) {
    const point = connection.pointsToConnect.find(
      (p) => (p.pcb_port_id ?? p.pointId) === terminalId,
    )
    if (!point?.layer) continue
    const layer = getLayerIndex(point.layer, grid.layerCount)
    return {
      terminal: {
        point: { ...point, layer: point.layer },
        terminalId,
        owner: index + 1,
        width: grid.widthByConnectionName.get(connection.name)!,
        cell: grid.getCell(point, layer)!,
      },
      copper: new BgaRoutingCopper(grid, input.board),
    }
  }
  throw new Error(`Missing terminal ${terminalId} in ${fixture}`)
}
