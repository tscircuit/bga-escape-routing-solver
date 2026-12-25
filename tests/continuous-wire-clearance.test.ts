import { expect, test } from "bun:test"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { hasWireClearance } from "lib/bga-escape-routing/hasWireClearance"
import type { BgaTrace } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("continuous clearance includes new copper and drops it on a routing retry", (): void => {
  const grid = new BgaRoutingGrid(twoPadEscape)
  const copper = new BgaRoutingCopper(grid, twoPadEscape.board)
  const route: BgaTrace["route"] = [
    { route_type: "wire", x: -0.8, y: 0, width: 0.127, layer: "top" },
    { route_type: "wire", x: 0.8, y: 0, width: 0.127, layer: "top" },
  ]
  const candidate = { route, owner: 1 }
  expect(hasWireClearance(candidate, copper)).toBe(true)
  copper.markRoute(
    [
      { route_type: "wire", x: 0.05, y: 0.2535, width: 0.127, layer: "top" },
      { route_type: "wire", x: 0.05, y: 0.8, width: 0.127, layer: "top" },
    ],
    2,
  )
  expect(hasWireClearance(candidate, copper)).toBe(false)
  copper.markBoard()
  expect(hasWireClearance(candidate, copper)).toBe(true)
})
