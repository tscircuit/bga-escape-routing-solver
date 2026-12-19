import { expect, test } from "bun:test"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import {
  BgaEscapeRoutingSolver,
  hasLocalThroughViaEscapes,
  type BgaRoutingBoard,
} from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a wired clock above a no-drill region leaves both escapes for the data branch", async (): Promise<void> => {
  const { board, bga } = twoPadEscape

  const data = {
    name: "DATA",
    pointsToConnect: [
      { x: -0.8, y: 4, layer: "top", pcb_port_id: "din" },
      { x: 0.8, y: 4, layer: "top", pcb_port_id: "dout" },
    ],
  }

  const mixed: BgaRoutingBoard = {
    ...board,
    bounds: { ...board.bounds, maxY: 5.2 },
    connections: [...board.connections, data],
    fixedTraces: [
      {
        type: "pcb_trace",
        pcb_trace_id: "clock",
        connection_name: "CLOCK",
        connectsTo: ["port_0", "port_1"],
        route: [
          { route_type: "wire", x: -0.8, y: 0, layer: "top", width: 0.127 },
          { route_type: "wire", x: 0.8, y: 0, layer: "top", width: 0.127 },
        ],
      },
    ],
    obstacles: [
      ...board.obstacles,
      ...data.pointsToConnect.map((point) => ({
        type: "rect" as const,
        shape: "circle" as const,
        center: { x: point.x, y: point.y },
        width: 0.4,
        height: 0.4,
        layers: ["top"],
        connectedTo: [point.pcb_port_id],
      })),
      {
        type: "rect",
        center: { x: 0, y: 0.8 },
        width: 4,
        height: 4,
        layers: ["inner1"],
        connectedTo: [],
      },
    ],
  }

  const input = { bga, board: mixed, signalLayers: [1, 2] }
  const before = structuredClone(input)
  const solver = new BgaEscapeRoutingSolver(input)

  solver.solve()
  expect(solver.error).toBeNull()
  expect(solver.stats.reservedEscapes).toBe(2)
  expect(solver.getOutput().map((trace) => trace.connectsTo)).toEqual([
    ["din", "dout"],
  ])
  expect(input).toEqual(before)
  expect(hasLocalThroughViaEscapes({ ...input, pointPairs: [data] })).toBe(true)

  const disconnected = new BgaEscapeRoutingSolver({
    ...input,
    board: { ...mixed, fixedTraces: [] },
  })

  disconnected.solve()
  expect(disconnected.failure).toBe("no_via_site")
  expect(disconnected.error).toContain("port_0")

  // Keep the fixed top trace visible through the inner-layer no-drill region.
  const graphics = solver.visualize()

  const overlay = {
    ...graphics,
    rects: graphics.rects?.map((rect) => ({ ...rect, fill: "#e6d4d466" })),
  }

  await expect(
    getSvgFromGraphicsObject(overlay, { backgroundColor: "white" }),
  ).toMatchSvgSnapshot(import.meta.path)
})
