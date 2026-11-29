import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, type BgaRoutingBoard } from "lib"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"

test("fixed wire-to-via and via-to-wire segments block same-layer wires and through drills", () => {
  const center = { x: 0, y: 0 }
  const upperMidpoint = { x: 0, y: 0.8 }
  const board: BgaRoutingBoard = {
    bounds: { minX: -2.4, maxX: 2.4, minY: -2.4, maxY: 2.4 },
    layerCount: 4,
    minTraceWidth: 0.12,
    traceClearance: 0.15,
    viaToPadClearance: 0.15,
    via: { padDiameter: 0.4, holeDiameter: 0.2 },
    obstacles: [],
    fixedTraces: [
      {
        type: "pcb_trace",
        pcb_trace_id: "wire_to_via_trunk",
        connection_name: "wire_to_via_trunk",
        route: [
          { route_type: "wire", x: -1.2, y: 0, layer: "inner2", width: 0.12 },
          {
            route_type: "via",
            x: 1.2,
            y: 0,
            from_layer: "inner2",
            to_layer: "top",
          },
        ],
      },
      {
        type: "pcb_trace",
        pcb_trace_id: "via_to_wire_trunk",
        connection_name: "via_to_wire_trunk",
        route: [
          {
            route_type: "via",
            x: -1.2,
            y: 0.8,
            from_layer: "top",
            to_layer: "inner1",
          },
          {
            route_type: "wire",
            x: 1.2,
            y: 0.8,
            layer: "inner1",
            width: 0.12,
          },
        ],
      },
    ],
    connections: [
      {
        name: "CLOCK",
        pointsToConnect: [
          { x: 0, y: -0.8, layer: "top", pcb_port_id: "clock_start" },
          { x: 0, y: 1.6, layer: "top", pcb_port_id: "clock_end" },
        ],
      },
    ],
  }

  const grid = new BgaRoutingGrid({
    board,
    signalLayers: [0, 1, 2, 3],
    bga: { center, pitch: 0.8 },
  })
  const copper = new BgaRoutingCopper(grid, board)
  const wireMask = copper.wires.get(0.12)
  if (!wireMask) {
    throw new Error("Expected wire mask for 0.12 mm trace width")
  }

  const centerZ0 = grid.getCell(center, 0)
  const centerZ2 = grid.getCell(center, 2)
  const upperZ0 = grid.getCell(upperMidpoint, 0)
  const upperZ1 = grid.getCell(upperMidpoint, 1)
  if (
    centerZ0 === undefined ||
    centerZ2 === undefined ||
    upperZ0 === undefined ||
    upperZ1 === undefined
  ) {
    throw new Error("Expected points inside BGA routing grid")
  }

  expect(wireMask[centerZ0]).toBe(0)
  expect(wireMask[centerZ2]).toBe(-1)
  expect(copper.canPlaceVia(centerZ0, 1)).toBe(false)

  expect(wireMask[upperZ0]).toBe(0)
  expect(wireMask[upperZ1]).toBe(-1)
  expect(copper.canPlaceVia(upperZ0, 1)).toBe(false)

  const solver = new BgaEscapeRoutingSolver({
    board,
    pointPairs: board.connections,
    signalLayers: [0, 2],
    bga: { center, pitch: 0.8 },
  })
  solver.solve()
  expect(solver.solved).toBe(true)
  const [routedTrace] = solver.getOutput()
  if (!routedTrace) {
    throw new Error("Expected routed CLOCK trace")
  }
  const inner2WiresCrossingOrigin = routedTrace.route.filter(
    (point) =>
      point.route_type === "wire" &&
      point.layer === "inner2" &&
      Math.abs(point.x) < 1 &&
      Math.abs(point.y) < 0.2,
  )
  expect(inner2WiresCrossingOrigin).toEqual([])
})
