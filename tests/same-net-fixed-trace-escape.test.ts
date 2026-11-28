import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, type BgaRoutingBoard } from "lib"

test("allows BGA terminal escape when a same-net fixedTrace stub touches the pad", () => {
  const board: BgaRoutingBoard = {
    bounds: { minX: -2, minY: -1.5, maxX: 2, maxY: 1.5 },
    layerCount: 4,
    minTraceWidth: 0.12,
    traceClearance: 0.12,
    viaToPadClearance: 0.12,
    via: { padDiameter: 0.32, holeDiameter: 0.2 },
    obstacles: [
      {
        type: "rect",
        shape: "circle",
        center: { x: -0.8, y: 0 },
        width: 0.4,
        height: 0.4,
        layers: ["top"],
        connectedTo: ["port_0"],
      },
      {
        type: "rect",
        shape: "circle",
        center: { x: 0.8, y: 0 },
        width: 0.4,
        height: 0.4,
        layers: ["top"],
        connectedTo: ["port_1"],
      },
    ],
    fixedTraces: [
      {
        type: "pcb_trace",
        pcb_trace_id: "decap_stub",
        connection_name: "VDD",
        route: [
          {
            route_type: "wire",
            x: -0.8,
            y: 0,
            layer: "top",
            width: 0.12,
            start_pcb_port_id: "port_0",
          },
          {
            route_type: "wire",
            x: -1.3,
            y: 0,
            layer: "top",
            width: 0.12,
          },
        ],
      },
    ],
    connections: [
      {
        name: "VDD",
        pointsToConnect: [
          { x: -0.8, y: 0, layer: "top", pcb_port_id: "port_0" },
          { x: 0.8, y: 0, layer: "top", pcb_port_id: "port_1" },
        ],
      },
    ],
  }

  const solver = new BgaEscapeRoutingSolver({
    board,
    pointPairs: board.connections,
    bga: { center: { x: -0.8, y: 0 }, pitch: 0.8 },
    signalLayers: [0, 1, 2, 3],
  })
  solver.solve()

  expect(solver.failed).toBe(false)
  expect(solver.solved).toBe(true)
  expect(solver.getOutput()).toHaveLength(1)
})
