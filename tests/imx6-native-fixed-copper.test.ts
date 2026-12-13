import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import { BgaEscapeRoutingSolver, type BgaEscapeRoutingSolverInput } from "lib"

const input = JSON.parse(
  gunzipSync(
    readFileSync(
      new URL("./fixtures/imx6-native-fixed-copper.json.gz", import.meta.url),
    ),
  ).toString("utf8"),
) as BgaEscapeRoutingSolverInput

// Native remaining phase from core-ddr-benchmark@831c08fb, without geometry changes.
test("shows the remaining i.MX6 branches beside fixed native data copper", async (): Promise<void> => {
  const original = structuredClone(input)
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()
  expect(solver.error).toBeNull()
  expect(solver.getOutput()).toHaveLength(14)
  expect(input).toEqual(original)
  await expect(
    getSvgFromGraphicsObject(solver.visualize(), { backgroundColor: "white" }),
  ).toMatchSvgSnapshot(import.meta.path)
})
