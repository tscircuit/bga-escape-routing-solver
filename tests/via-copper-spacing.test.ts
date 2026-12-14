import { expect, test } from "bun:test"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("via placement honors the declared copper spacing independently of trace spacing", (): void => {
  const input = structuredClone(twoPadEscape)
  input.board.obstacles = []
  input.board.fixedTraces = []
  input.board.traceClearance = 0.0889
  input.board.minPadEdgeToPadEdgeClearance = 0.1
  input.board.via = { padDiameter: 0.4, holeDiameter: 0.2 }
  const grid = new BgaRoutingGrid(input)
  const copper = new BgaRoutingCopper(grid, input.board)
  copper.markRoute(
    [
      {
        route_type: "via",
        x: 0.35,
        y: 0.35,
        from_layer: "top",
        to_layer: "bottom",
      },
    ],
    2,
  )
  expect(copper.canPlaceVia(grid.getCell({ x: 0, y: 0 }, 0)!, 1)).toBe(false)
  expect(copper.canPlaceVia(grid.getCell({ x: -0.05, y: 0 }, 0)!, 1)).toBe(true)
})
