import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a staircase keeps its detour when the longer diagonal would cross a pad", (): void => {
  const input = structuredClone(twoPadEscape)
  input.terminalRouting = "start_on_pad"
  input.board.connections[0]!.pointsToConnect[1]!.y = 0.8
  input.board.obstacles[1]!.center.y = 0.8
  // The single-bend path from (-0.8, 0) to (0, 0.8) would run through this pad.
  input.board.obstacles.push({
    type: "rect",
    width: 0.1,
    height: 0.1,
    center: { x: -0.3, y: 0.5 },
    layers: ["top"],
    connectedTo: [],
  })
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  expect(solver.solved).toBe(true)
  const [trace] = solver.getOutput()
  expect(trace!.route).toHaveLength(5)
  expect(trace!.route[1]!.y).toBeCloseTo(0.25)
  expect(trace!.route[2]!.y).toBeCloseTo(0.25)
})
