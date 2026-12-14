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

test("ButterStick cannot reach its existing clock via", async (): Promise<void> => {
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
  expect(hasLocalThroughViaEscapes(input)).toBe(false)
  const solver = new BgaEscapeRoutingSolver(input)
  await expect(
    getSvgFromGraphicsObject(solver.visualize(), { backgroundColor: "white" }),
  ).toMatchSvgSnapshot(import.meta.path)
  solver.solve()
  expect(solver.failure).toBe("no_via_site")
  expect(input).toEqual(original)
})
