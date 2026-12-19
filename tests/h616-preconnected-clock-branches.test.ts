import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import type { BgaEscapeRoutingSolverInput } from "lib"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import {
  getEscapedTerminalPairs,
  getFixedTerminalGroups,
} from "lib/bga-escape-routing/getEscapedTerminalPairs"
import type { EscapedTerminal } from "lib/bga-escape-routing/getEscapedTraceRoute"

const input = JSON.parse(
  gunzipSync(
    readFileSync(
      new URL(
        "./fixtures/h616-preconnected-clock-branches.json.gz",
        import.meta.url,
      ),
    ),
  ).toString("utf8"),
) as BgaEscapeRoutingSolverInput

test("H616 needs only five branches after the supplied bus copper connects its clock pads", () => {
  const grid = new BgaRoutingGrid(input)
  const fixedGroups = getFixedTerminalGroups(input.board.fixedTraces)
  const branches = []
  for (const [index, connection] of input.board.connections.entries()) {
    const terminals: EscapedTerminal[] = connection.pointsToConnect.map(
      (point) => {
        const cell = grid.getCell(point, 0)!
        return {
          point: { ...point, layer: point.layer as "top" | "bottom" },
          terminalId: point.pcb_port_id!,
          owner: index + 1,
          width: grid.widthByConnectionName.get(connection.name)!,
          cell,
          viaSite: cell,
          path: [cell],
        }
      },
    )
    const pointPairs = input.pointPairs.filter(
      (pair) =>
        pair.rootConnectionName === connection.name ||
        pair.name === connection.name ||
        pair.__rootConnectionNames?.includes(connection.name),
    )
    const pairs = getEscapedTerminalPairs(
      { terminals, pointPairs, fixedGroups },
      grid,
    )
    expect(pairs).toBeDefined()
    branches.push(...pairs!)
  }
  expect(branches).toHaveLength(5)
  expect(branches.map((branch) => branch.connectionName).sort()).toEqual(
    input.pointPairs.map((pair) => pair.name).sort(),
  )
})
