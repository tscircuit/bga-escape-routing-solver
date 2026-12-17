import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, hasLocalThroughViaEscapes } from "lib"
import type { BgaRoutingBoard } from "lib"

test("requires a real via site when terminal surfaces are not permitted", () => {
  const board: BgaRoutingBoard = {
    bounds: { minX: -1, maxX: 1, minY: -1, maxY: 1 },
    minBoardEdgeClearance: 0.2,
    layerCount: 4,
    minTraceWidth: 0.12,
    traceClearance: 0.15,
    viaToPadClearance: 0.15,
    via: { padDiameter: 0.4, holeDiameter: 0.2 },
    fixedTraces: [],
    obstacles: [
      {
        type: "rect",
        center: { x: 0, y: 0 },
        width: 1.8,
        height: 1.8,
        layers: ["inner1"],
        connectedTo: [],
      },
    ],
    connections: [
      {
        name: "CLOCK",
        pointsToConnect: [
          { x: -0.4, y: 0, layer: "top", pcb_port_id: "cpu_clock" },
          { x: 0.4, y: 0, layer: "top", pcb_port_id: "ram_clock" },
        ],
      },
    ],
  }
  const input = {
    board,
    pointPairs: board.connections,
    signalLayers: [1, 2],
    bga: { center: { x: 0, y: 0 }, pitch: 0.8 },
  }
  expect(hasLocalThroughViaEscapes(input)).toBe(false)
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()

  expect(solver.solved).toBe(false)
  expect(solver.failure).toBe("no_via_site")
  expect(solver.error).toContain("cpu_clock")
  expect(() => solver.getOutput()).toThrow()
  const surfaceSolver = new BgaEscapeRoutingSolver({
    ...input,
    signalLayers: [0, 1, 2, 3],
  })
  surfaceSolver.solve()
  expect(surfaceSolver.solved).toBe(true)
  expect(
    surfaceSolver
      .getOutput()
      .flatMap((trace) =>
        trace.route.filter((point) => point.route_type === "via"),
      ),
  ).toHaveLength(0)
})
