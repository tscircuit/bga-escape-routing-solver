import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("keeps the shorter inner route when a surface detour would add wire", (): void => {
  const input = structuredClone(twoPadEscape)
  input.board.obstacles.push({
    type: "rect",
    width: 0.1,
    height: 1.1,
    center: { x: 0, y: 0 },
    layers: ["top"],
    connectedTo: [],
  })
  // The 2.34 mm surface path fits the 2.4 mm search radius, but the
  // existing route uses only 2.24 mm of planar wire.
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  const [trace] = solver.getOutput()
  expect(trace!.route.filter((p) => p.route_type === "via")).toHaveLength(2)
})
