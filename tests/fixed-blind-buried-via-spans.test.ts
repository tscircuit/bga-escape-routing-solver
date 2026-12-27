import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, type BgaRoutingBoard } from "lib"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { hasWireClearance } from "lib/bga-escape-routing/hasWireClearance"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a fixed blind or buried via blocks wires only on its spanned layers while still blocking through drills", () => {
  const board: BgaRoutingBoard = {
    bounds: { minX: -2, maxX: 2, minY: -2, maxY: 2 },
    layerCount: 4,
    minTraceWidth: 0.12,
    traceClearance: 0.15,
    viaToPadClearance: 0.15,
    via: { padDiameter: 0.4, holeDiameter: 0.2 },
    obstacles: [],
    fixedTraces: [
      {
        type: "pcb_trace",
        pcb_trace_id: "blind_top_inner1",
        connection_name: "NET_A",
        route: [
          {
            route_type: "via",
            x: -0.8,
            y: 0,
            from_layer: "top",
            to_layer: "inner1",
            layers: ["top", "inner1"],
          },
        ],
      },
      {
        type: "pcb_trace",
        pcb_trace_id: "buried_inner1_inner2",
        connection_name: "NET_B",
        route: [
          {
            route_type: "via",
            x: 0,
            y: 0,
            from_layer: "inner1",
            to_layer: "inner2",
            layers: ["inner1", "inner2"],
          },
        ],
      },
      {
        type: "pcb_trace",
        pcb_trace_id: "blind_top_inner2_endpoints_only",
        connection_name: "NET_C",
        route: [
          {
            route_type: "via",
            x: 0.8,
            y: 0,
            from_layer: "top",
            to_layer: "inner2",
            layers: ["top", "inner2"],
          },
        ],
      },
    ],
    connections: [
      {
        name: "CLOCK",
        pointsToConnect: [
          { x: -1.2, y: -1, layer: "top", pcb_port_id: "p1" },
          { x: 1.2, y: 1, layer: "top", pcb_port_id: "p2" },
        ],
      },
    ],
  }

  const grid = new BgaRoutingGrid({
    board,
    signalLayers: [0, 1, 2, 3],
    bga: { center: { x: 0, y: 0 }, pitch: 0.8 },
  })
  const copper = new BgaRoutingCopper(grid, board)
  const wireMask = copper.wires.get(0.12)!

  // Blind via on [top, inner1]: blocks top/inner1 wires and through-vias, leaves inner2/bottom clear.
  const blindPos = { x: -0.8, y: 0 }
  expect(wireMask[grid.getCell(blindPos, 0)!]).toBe(-1)
  expect(wireMask[grid.getCell(blindPos, 1)!]).toBe(-1)
  expect(wireMask[grid.getCell(blindPos, 2)!]).toBe(0)
  expect(wireMask[grid.getCell(blindPos, 3)!]).toBe(0)
  expect(copper.canPlaceVia(grid.getCell(blindPos, 0)!, 1)).toBe(false)
  expect(
    hasWireClearance(
      {
        owner: 1,
        route: [
          { route_type: "wire", x: -1.1, y: 0, layer: "inner2", width: 0.12 },
          { route_type: "wire", x: -0.5, y: 0, layer: "inner2", width: 0.12 },
        ],
      },
      copper,
    ),
  ).toBe(true)

  // Buried via on [inner1, inner2]: blocks inner1/inner2 wires and through-vias, leaves top/bottom clear.
  const buriedPos = { x: 0, y: 0 }
  expect(wireMask[grid.getCell(buriedPos, 0)!]).toBe(0)
  expect(wireMask[grid.getCell(buriedPos, 1)!]).toBe(-1)
  expect(wireMask[grid.getCell(buriedPos, 2)!]).toBe(-1)
  expect(wireMask[grid.getCell(buriedPos, 3)!]).toBe(0)
  expect(copper.canPlaceVia(grid.getCell(buriedPos, 0)!, 1)).toBe(false)

  // Blind via specifying endpoints ["top", "inner2"]: physically drills through inner1 as well, leaving only bottom clear.
  const spannedPos = { x: 0.8, y: 0 }
  expect(wireMask[grid.getCell(spannedPos, 0)!]).toBe(-1)
  expect(wireMask[grid.getCell(spannedPos, 1)!]).toBe(-1)
  expect(wireMask[grid.getCell(spannedPos, 2)!]).toBe(-1)
  expect(wireMask[grid.getCell(spannedPos, 3)!]).toBe(0)
  expect(copper.canPlaceVia(grid.getCell(spannedPos, 0)!, 1)).toBe(false)
})

test("BgaEscapeRoutingSolver routes an inner2 trunk beneath a row of top-to-inner1 blind vias", () => {
  const input = structuredClone(twoPadEscape)
  // Restrict routing to inner2 (no surface routing on top) and place a vertical
  // barrier of top-to-inner1 blind vias across x = 0 spanning the full board height.
  input.signalLayers = [2]
  input.board.fixedTraces = [
    {
      type: "pcb_trace",
      pcb_trace_id: "blind_via_barrier",
      connection_name: "OTHER",
      route: [-0.9, -0.45, 0, 0.45, 0.9].map((y) => ({
        route_type: "via" as const,
        x: 0,
        y,
        from_layer: "top",
        to_layer: "inner1",
        layers: ["top", "inner1"],
      })),
    },
  ]

  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()

  expect(solver.failed).toBe(false)
  expect(solver.solved).toBe(true)
  const traces = solver.getOutput()
  expect(traces).toHaveLength(1)
  const inner2Wires = traces[0]!.route.filter(
    (point) => point.route_type === "wire" && point.layer === "inner2",
  )
  expect(inner2Wires.length).toBeGreaterThanOrEqual(2)
})
