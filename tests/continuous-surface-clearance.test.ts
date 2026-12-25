import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a surface shortcut must clear a circular pad between grid points", (): void => {
  const input = structuredClone(twoPadEscape)
  input.bga.pitch = 1.6
  // On the 0.1 mm grid both adjacent cells are clear. The direct wire at
  // y = 0 passes the pad at x = 0.05 with a gap of 0.24 - 0.05 - 0.0635 mm.
  const center = { x: 0.05, y: 0.24 }
  input.board.obstacles.push({
    type: "rect",
    shape: "circle",
    center,
    width: 0.1,
    height: 0.1,
    layers: ["top"],
    connectedTo: [],
  })
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  expect(solver.solved).toBe(true)
  const [trace] = solver.getOutput()
  expect(
    trace!.route.filter((point) => point.route_type === "via"),
  ).toHaveLength(2)

  // Equality is legal. Moving the pad by 0.0005 mm restores the direct path.
  center.y = 0.2405
  const tangent = new BgaEscapeRoutingSolver(input)
  tangent.solve()
  expect(tangent.getOutput()[0]!.route).toHaveLength(2)
})
