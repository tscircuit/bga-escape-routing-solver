import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import {
  BgaEscapeRoutingSolver,
  hasLocalThroughViaEscapes,
  type BgaEscapeRoutingSolverInput,
} from "../lib"

test("ButterStick reaches existing barrels without moving its coupled buses", async (): Promise<void> => {
  const input = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/butterstick-existing-clock-via.json.gz",
          import.meta.url,
        ),
      ),
    ).toString(),
  ) as BgaEscapeRoutingSolverInput
  const original = structuredClone(input)
  expect(hasLocalThroughViaEscapes(input)).toBe(true)
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  expect(solver.error).toBeNull()
  expect(solver.solved).toBe(true)
  expect(solver.getOutput()).toHaveLength(6)
  expect(input).toEqual(original)
  await expect(
    getSvgFromGraphicsObject(solver.visualize(), { backgroundColor: "white" }),
  ).toMatchSvgSnapshot(import.meta.path)
})
