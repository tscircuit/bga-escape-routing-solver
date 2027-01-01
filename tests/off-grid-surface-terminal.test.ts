import { expect, test } from "bun:test"
import {
  BgaEscapeRoutingSolver,
  type BgaEscapeRoutingSolverInput,
  type BgaRoutingBoard,
} from "lib"
import { BgaRoutingCopper } from "../lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "../lib/bga-escape-routing/BgaRoutingGrid"
import { hasWireClearance } from "../lib/bga-escape-routing/hasWireClearance"

function createOffGridBoardInput({
  terminalRouting,
}: {
  terminalRouting?: "start_on_pad"
}): BgaEscapeRoutingSolverInput {
  const startCenter = { x: -0.8, y: 0.024 }
  const endCenter = { x: 0.8, y: 0 }
  const board: BgaRoutingBoard = {
    bounds: { minX: -2, minY: -1.2, maxX: 2, maxY: 1.2 },
    layerCount: 4,
    minTraceWidth: 0.127,
    traceClearance: 0.127,
    viaToPadClearance: 0.127,
    via: { padDiameter: 0.327, holeDiameter: 0.2 },
    obstacles: [
      {
        type: "rect",
        shape: "circle",
        center: startCenter,
        width: 0.4,
        height: 0.4,
        layers: ["top"],
        connectedTo: ["port_0"],
      },
      {
        type: "rect",
        shape: "circle",
        center: endCenter,
        width: 0.4,
        height: 0.4,
        layers: ["top"],
        connectedTo: ["port_1"],
      },
      {
        // Clears the grid-aligned y=0 corridor (0.395 >= 0.0635 + 0.127 + 0.2),
        // but violates clearance for a direct diagonal chord from (-0.8, 0.024) to (0.8, 0).
        type: "rect",
        shape: "circle",
        center: { x: -0.5, y: 0.395 },
        width: 0.4,
        height: 0.4,
        layers: ["top"],
        connectedTo: ["foreign_blocker"],
      },
    ],
    fixedTraces: [],
    connections: [
      {
        name: "CLOCK",
        pointsToConnect: [
          { ...startCenter, layer: "top", pcb_port_id: "port_0" },
          { ...endCenter, layer: "top", pcb_port_id: "port_1" },
        ],
      },
    ],
  }

  return {
    board,
    pointPairs: board.connections,
    bga: { center: { x: 0, y: 0 }, pitch: 0.8 },
    signalLayers: [0, 2],
    ...(terminalRouting ? { terminalRouting } : {}),
  }
}

test("preserves snapped grid entry vertex for off-grid surface terminals", () => {
  for (const mode of ["start_on_pad", "reserved_escape"] as const) {
    const input = createOffGridBoardInput(
      mode === "start_on_pad" ? { terminalRouting: "start_on_pad" } : {},
    )
    const solver = new BgaEscapeRoutingSolver(input)
    solver.solve()

    expect(solver.solved).toBe(true)
    expect(solver.failed).toBe(false)

    const output = solver.getOutput()
    expect(output).toHaveLength(1)
    const trace = output[0]!
    const first = trace.route[0]!
    const second = trace.route[1]!
    const last = trace.route.at(-1)!

    expect(first.route_type).toBe("wire")
    expect(first.x).toBeCloseTo(-0.8, 9)
    expect(first.y).toBeCloseTo(0.024, 9)
    if (first.route_type === "wire") {
      expect(first.start_pcb_port_id).toBe("port_0")
    }

    expect(last.route_type).toBe("wire")
    expect(last.x).toBeCloseTo(0.8, 9)
    expect(last.y).toBeCloseTo(0, 9)
    if (last.route_type === "wire") {
      expect(last.end_pcb_port_id).toBe("port_1")
    }

    // The snapped grid entry vertex (-0.8, 0) must be kept before the straight corridor run.
    expect(second.route_type).toBe("wire")
    expect(second.x).toBeCloseTo(-0.8, 9)
    expect(second.y).toBeCloseTo(0, 9)
    expect(
      trace.route.filter((point) => point.route_type === "via"),
    ).toHaveLength(0)

    const copper = new BgaRoutingCopper(new BgaRoutingGrid(input), input.board)
    expect(hasWireClearance({ route: trace.route, owner: 1 }, copper)).toBe(
      true,
    )
  }
})
