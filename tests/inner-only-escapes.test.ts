import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("keeps both escapes when the pad surface is excluded from signal routing", (): void => {
  const solver = new BgaEscapeRoutingSolver({
    ...twoPadEscape,
    signalLayers: [2],
  })
  solver.solve()
  const [trace] = solver.getOutput()
  expect(trace!.route.filter((p) => p.route_type === "via")).toEqual([
    expect.objectContaining({ from_layer: "top", to_layer: "inner2" }),
    expect.objectContaining({ from_layer: "inner2", to_layer: "top" }),
  ])
})
