import { expect, test } from "bun:test"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { isBgaWireSegmentClear } from "lib/bga-escape-routing/isBgaWireSegmentClear"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a staircase diagonal must clear a rotated pad between grid cells", (): void => {
  const input = structuredClone(twoPadEscape)
  input.bga.pitch = 1.6
  // The nearest pad edge is parallel to the diagonal, 0.19 mm from its
  // centerline. Its projection falls between (0, 0) and (0.1, 0.1).
  const offset = 0.24 / Math.SQRT2
  input.board.obstacles.push({
    type: "rect",
    center: { x: 0.05 - offset, y: 0.05 + offset },
    width: 0.04,
    height: 0.1,
    ccwRotationDegrees: 45,
    layers: ["top"],
    connectedTo: [],
  })
  const grid = new BgaRoutingGrid(input)
  const copper = new BgaRoutingCopper(grid, input.board)
  const width = input.board.minTraceWidth
  const clear = isBgaWireSegmentClear(
    {
      from: { route_type: "wire", x: -0.4, y: -0.4, width, layer: "top" },
      to: { route_type: "wire", x: 0.4, y: 0.4, width, layer: "top" },
      owner: 1,
    },
    copper,
  )
  expect(clear).toBe(false)
})
