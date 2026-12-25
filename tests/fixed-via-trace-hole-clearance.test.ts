import { expect, test } from "bun:test"
import type { BgaRoutingBoard, BgaTrace } from "lib"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { hasWireClearance } from "lib/bga-escape-routing/hasWireClearance"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("wire occupancy keeps the declared clearance to a fixed drilled hole", (): void => {
  const via: BgaTrace = {
    type: "pcb_trace",
    pcb_trace_id: "fixed_via",
    connection_name: "DATA",
    route: [
      { route_type: "wire", x: 0, y: 0, layer: "top", width: 0.1 },
      {
        route_type: "via",
        x: 0,
        y: 0,
        from_layer: "top",
        to_layer: "bottom",
        via_diameter: 0.3,
        via_hole_diameter: 0.2,
      },
      { route_type: "wire", x: 0, y: 0, layer: "bottom", width: 0.1 },
    ],
  }
  const board: BgaRoutingBoard = {
    ...twoPadEscape.board,
    minTraceWidth: 0.1,
    traceClearance: 0.05,
    via: { padDiameter: 0.3, holeDiameter: 0.2 },
    fixedTraces: [via],
  }
  const grid = new BgaRoutingGrid({ ...twoPadEscape, board })
  const normal = new BgaRoutingCopper(grid, board)
  const strict = new BgaRoutingCopper(grid, {
    ...board,
    minTraceToHoleEdgeClearance: 0.2,
  })
  const near = grid.getCell({ x: 0.3, y: 0 }, 2)!
  const far = grid.getCell({ x: 0.4, y: 0 }, 2)!

  expect(normal.wires.get(0.1)![near]).toBe(0)
  expect(strict.wires.get(0.1)![near]).toBe(-1)
  expect(strict.wires.get(0.1)![far]).toBe(0)

  const route: BgaTrace["route"] = [
    { route_type: "wire", x: 0.3, y: -0.5, layer: "inner2", width: 0.1 },
    { route_type: "wire", x: 0.3, y: 0.5, layer: "inner2", width: 0.1 },
  ]
  expect(hasWireClearance({ route, owner: 1 }, normal)).toBe(true)
  expect(hasWireClearance({ route, owner: 1 }, strict)).toBe(false)
})
