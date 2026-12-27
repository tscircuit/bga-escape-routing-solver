import { expect, test } from "bun:test"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a composite pad escapes even when its terminal is listed last", async (): Promise<void> => {
  const input = structuredClone(twoPadEscape)
  const pad = input.board.obstacles[0]!
  pad.connectedTo.push("source_pad")
  input.board.obstacles.push(
    { ...pad, width: 0.3, height: 0.3, connectedTo: ["source_pad", "stub"] },
    { ...pad, width: 0.2, height: 0.2, connectedTo: ["stub"] },
  )
  const forward = new BgaEscapeRoutingSolver(structuredClone(input))
  forward.solve()
  expect(forward.getOutput()).toHaveLength(1)

  input.board.obstacles.reverse()
  const reversed = new BgaEscapeRoutingSolver(input)
  reversed.solve()
  expect(reversed.error).toBeNull()
  expect(reversed.getOutput()).toEqual(forward.getOutput())

  const svg = getSvgFromGraphicsObject(reversed.visualize(), {
    backgroundColor: "white",
  })
  await expect(svg).toMatchSvgSnapshot(import.meta.path)
})
