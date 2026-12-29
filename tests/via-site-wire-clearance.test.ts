import { expect, test } from "bun:test"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("via sites respect the stricter pad or drill gap at a marked wire", (): void => {
  const input = structuredClone(twoPadEscape)
  const { board } = input
  board.obstacles = []
  board.fixedTraces = []
  board.traceClearance = 0.0625
  board.via = { padDiameter: 0.375, holeDiameter: 0.25 }
  const grid = new BgaRoutingGrid(input)
  const site = grid.getCell({ x: 0, y: 0 }, 0)!
  const center = grid.getPoint(site)

  // Board-world mm. The pad rule requires 0.3125 mm centre separation.
  // A 0.25 mm drill gap raises that minimum to 0.4375 mm.
  for (const [holeGap, separation, allowed] of [
    [undefined, 0.375, true],
    [0.01, 0.3, false],
    [0.25, 0.4374, false],
    [0.25, 0.4375, true],
    [0.25, 0.4376, true],
  ] as const) {
    const copper = new BgaRoutingCopper(grid, {
      ...board,
      minTraceToHoleEdgeClearance: holeGap,
    })
    copper.markRoute(
      [-1, 1].map((x) => ({
        route_type: "wire",
        layer: "inner1",
        width: 0.125,
        x,
        y: center.y + separation,
      })),
      2,
    )
    expect(copper.canPlaceVia(site, 1)).toBe(allowed)
  }
})
