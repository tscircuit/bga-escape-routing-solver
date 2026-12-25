import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a top-layer obstacle preserves the clear inner route", (): void => {
  const input = structuredClone(twoPadEscape)
  input.board.obstacles.push({
    type: "rect",
    width: 0.1,
    height: 2.4,
    center: { x: 0, y: 0 },
    layers: ["top"],
    connectedTo: [],
  })
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  const [trace] = solver.getOutput()
  expect(trace!.route.filter((p) => p.route_type === "via")).toHaveLength(2)
})
