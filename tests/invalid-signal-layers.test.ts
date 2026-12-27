import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, hasLocalThroughViaEscapes } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("rejects invalid signal-layer indices before routing or escape qualification", () => {
  for (const signalLayers of [
    [0, 1.5, 2],
    [0, 2, -1],
    [0, 2, 4],
    [0, 2, NaN],
    [0, 2, Infinity],
  ]) {
    const input = { ...twoPadEscape, signalLayers }
    const solver = new BgaEscapeRoutingSolver(input)
    expect(() => solver.solve()).toThrow("Invalid BGA signal layer")
    expect(solver.solved).toBe(false)
    expect(() => solver.getOutput()).toThrow()
    expect(() => hasLocalThroughViaEscapes(input)).toThrow(
      "Invalid BGA signal layer",
    )
  }
  const solver = new BgaEscapeRoutingSolver(twoPadEscape)
  solver.solve()
  expect(solver.solved).toBe(true)
  expect(solver.getOutput()).toHaveLength(1)
})
