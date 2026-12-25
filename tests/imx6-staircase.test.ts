import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import "bun-match-svg"
import {
  getSvgFromGraphicsObject,
  type GraphicsObject,
  type Line,
} from "graphics-debug"
import { BgaEscapeRoutingSolver, type BgaEscapeRoutingSolverInput } from "lib"

function getInnerRun(graphics: GraphicsObject): {
  svg: string
  lines: Line[]
  length: number
} {
  // Show one layer as solid copper, with the two via centers in board-world mm.
  const lines = graphics.lines!.filter(
    (line) => line.label === "source_net_8_mst0" && line.layer === "z2",
  )
  const ends = [lines[0]!.points[0]!, lines.at(-1)!.points[1]!]
  const svg = getSvgFromGraphicsObject(
    {
      coordinateSystem: "cartesian",
      lines: [
        {
          ...lines[0]!,
          points: [ends[0]!, ...lines.map((line) => line.points[1]!)],
          strokeDash: undefined,
        },
      ],
      circles: graphics.circles!.filter(({ center }) =>
        ends.some((end) => center.x === end.x && center.y === end.y),
      ),
    },
    { backgroundColor: "white", svgWidth: 720, svgHeight: 260 },
  )
  const length = lines.reduce((mm, { points }) => {
    const [a, b] = points
    return mm + Math.hypot(b!.x - a!.x, b!.y - a!.y)
  }, 0)
  return { svg, lines, length }
}

test("i.MX6 simplifies the inner staircase between the same two vias", async (): Promise<void> => {
  const input = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL("./fixtures/imx6-native-fixed-copper.json.gz", import.meta.url),
      ),
    ).toString("utf8"),
  ) as BgaEscapeRoutingSolverInput
  const solver = new BgaEscapeRoutingSolver(input)
  while (
    !solver.failed &&
    !solver.solved &&
    solver.stats.routedPointPairs < input.pointPairs.length
  )
    solver.step()
  const before = getInnerRun(solver.visualize())
  expect(before.lines).toHaveLength(22)
  await expect(before.svg).toMatchSvgSnapshot(import.meta.path, "before")

  solver.solve()
  expect(solver.solved).toBe(true)
  const after = getInnerRun(solver.visualize())
  expect(after.lines).toHaveLength(6)
  expect(after.lines[0]!.points[0]).toEqual(before.lines[0]!.points[0])
  expect(after.lines.at(-1)!.points[1]).toEqual(before.lines.at(-1)!.points[1])
  expect(after.length).toBeCloseTo(before.length, 9)
  await expect(after.svg).toMatchSvgSnapshot(import.meta.path, "after")
})
