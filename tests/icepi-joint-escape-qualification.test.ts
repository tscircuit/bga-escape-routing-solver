import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import {
  BgaEscapeRoutingSolver,
  hasLocalThroughViaEscapes,
  type BgaEscapeRoutingSolverInput,
} from "../lib"

test("iCEPi qualification rejects competing terminal escapes", (): void => {
  const input = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/icepi-joint-escape-qualification.json.gz",
          import.meta.url,
        ),
      ),
    ).toString(),
  ) as BgaEscapeRoutingSolverInput
  expect(hasLocalThroughViaEscapes(input)).toBe(false)
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  expect(solver.solved).toBe(false)
  expect(solver.failure).toBe("no_via_site")
  expect(() => solver.getOutput()).toThrow()
})
