import { expect, test } from "bun:test"
import { reachableSurfaceSpans } from "lib/bga-escape-routing/reachableSurfaceSpans"
import { getCapturedTerminal } from "./fixtures/getCapturedTerminal"

test("visits each reachable run once across diagonal gaps and rejoining paths", (): void => {
  const { terminal, copper } = getCapturedTerminal(
    "butterstick-existing-clock-via.json.gz",
    "pcb_port_580",
  )
  const { columns, layerSize } = copper.grid
  const offset = (copper.grid.layerCount - 1) * layerSize
  const wires = copper.wires.get(terminal.width)!
  wires.fill(-1, offset)
  // The first two runs on the bottom surface only touch at a corner.
  wires.fill(terminal.owner, offset, offset + 3)
  wires.fill(0, offset + columns + 3, offset + columns + 6)
  // Split around a foreign net, then rejoin in the last row.
  wires.fill(0, offset + 2 * columns + 2, offset + 2 * columns + 7)
  wires[offset + 2 * columns + 4] = terminal.owner + 1
  wires.fill(0, offset + 3 * columns + 3, offset + 3 * columns + 6)
  // A diagonal from column zero must not wrap to the far edge.
  wires[offset + columns - 1] = 0

  const corner = { ...terminal, cell: offset }
  const spans = [...reachableSurfaceSpans(corner, copper)]
  expect(spans.sort(([a], [b]) => a - b)).toEqual([
    [0, 2],
    [columns + 3, columns + 5],
    [2 * columns + 2, 2 * columns + 3],
    [2 * columns + 5, 2 * columns + 6],
    [3 * columns + 3, 3 * columns + 5],
  ])
})
