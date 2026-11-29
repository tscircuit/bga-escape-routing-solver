import { expect, test } from "bun:test"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("shows the top-layer connection above an occupied inner layer", async (): Promise<void> => {
  const board = {
    ...twoPadEscape.board,
    fixedTraces: [],
    obstacles: [
      ...twoPadEscape.board.obstacles,
      {
        type: "rect" as const,
        center: { x: 0, y: 0 },
        width: 4,
        height: 2.4,
        layers: ["inner1"],
        connectedTo: [],
      },
    ],
  }
  const solver = new BgaEscapeRoutingSolver({
    ...twoPadEscape,
    board,
    terminalRouting: "start_on_pad",
  })
  solver.solve()

  const [trace] = solver.getOutput()
  expect(trace?.route).toEqual([
    expect.objectContaining({
      route_type: "wire",
      layer: "top",
      start_pcb_port_id: "port_0",
    }),
    expect.objectContaining({
      route_type: "wire",
      layer: "top",
      end_pcb_port_id: "port_1",
    }),
  ])

  const graphics = solver.visualize()
  const topCopper = {
    ...graphics,
    rects: graphics.rects?.filter((rect) => rect.layer === "z0"),
  }
  await expect(
    getSvgFromGraphicsObject(topCopper, { backgroundColor: "white" }),
  ).toMatchSvgSnapshot(import.meta.path)
})
