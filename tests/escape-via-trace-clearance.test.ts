import { expect, test } from "bun:test"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("escape drills clear a fixed wire on a layer outside the signal route", async (): Promise<void> => {
  const input = structuredClone(twoPadEscape)
  input.signalLayers = [2]
  const { board } = input
  board.minTraceWidth = 0.1
  board.traceClearance = 0.05
  board.minTraceToHoleEdgeClearance = 0.2
  board.via = { padDiameter: 0.3, holeDiameter: 0.2 }
  // The CLOCK trunk uses inner2, but its through drills also cross DATA on inner1.
  const wireY = 0.25
  const wireWidth = 0.1
  board.fixedTraces[0]!.route = [-1.3, 1.3].map((x) => ({
    route_type: "wire",
    layer: "inner1",
    x,
    y: wireY,
    width: wireWidth,
  }))
  const original = structuredClone(input)
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()

  expect(solver.error).toBeNull()
  expect(input).toEqual(original)
  const traces = solver.getOutput()
  expect(traces).toHaveLength(1)
  const vias = traces[0]!.route.filter((point) => point.route_type === "via")
  expect(vias).toHaveLength(2)
  for (const via of vias) {
    // Board-world distances in mm, measured from the closest point of the wire.
    const dx = Math.max(0, Math.abs(via.x) - 1.3)
    const distance = Math.hypot(dx, via.y - wireY)
    const gap = distance - (wireWidth + via.via_hole_diameter!) / 2
    expect(gap).toBeGreaterThanOrEqual(board.minTraceToHoleEdgeClearance - 1e-8)
  }
  await expect(
    getSvgFromGraphicsObject(solver.visualize(), { backgroundColor: "white" }),
  ).toMatchSvgSnapshot(import.meta.path)
})
