import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("rejects a shorter surface route with more bends than the inner route", (): void => {
  const input = structuredClone(twoPadEscape)
  input.board.obstacles.push({
    type: "rect",
    width: 0.1,
    height: 0.3,
    center: { x: 0.05, y: 0.1 },
    layers: ["top"],
    connectedTo: [],
  })
  // The 1.81 mm surface path needs three bends. The inner route needs two.
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  const [trace] = solver.getOutput()
  expect(trace!.route.filter((p) => p.route_type === "via")).toHaveLength(2)
})
