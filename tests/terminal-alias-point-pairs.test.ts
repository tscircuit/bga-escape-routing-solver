import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "../lib"

test("resolves pointPairs keyed by pointId when board terminals also declare pcb_port_id", () => {
  const solver = new BgaEscapeRoutingSolver({
    board: {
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
      fixedTraces: [],
      connections: [
        {
          name: "CLOCK",
          pointsToConnect: [
            {
              x: -0.8,
              y: 0,
              layer: "top",
              pcb_port_id: "port_0",
              pointId: "ball_A1",
            },
            {
              x: 0.8,
              y: 0,
              layer: "top",
              pcb_port_id: "port_1",
              pointId: "ball_A2",
            },
          ],
        },
      ],
    },
    pointPairs: [
      {
        name: "CLOCK_mst0",
        rootConnectionName: "CLOCK",
        pointsToConnect: [
          { x: -0.8, y: 0, layer: "top", pointId: "ball_A1" },
          { x: 0.8, y: 0, layer: "top", pointId: "ball_A2" },
        ],
      },
    ],
    bga: { center: { x: -0.8, y: 0 }, pitch: 0.8 },
    signalLayers: [0, 2],
  })

  solver.solve()
  expect(solver.solved).toBe(true)
  expect(solver.getOutput()).toHaveLength(1)
  expect(solver.getOutput()[0]?.connection_name).toBe("CLOCK_mst0")
})
