import { expect, test } from "bun:test"
import "bun-match-svg"
import { getBounds, getSvgFromGraphicsObject } from "graphics-debug"
import { BgaEscapeRoutingSolver, type BgaEscapeRoutingSolverInput } from "lib"
import capture from "./fixtures/stm32mp157-ddr.json"

test("routes the original STM32 nets without a caller-supplied spanning tree", async (): Promise<void> => {
  const { pointPairs, ...input } = capture as BgaEscapeRoutingSolverInput
  const fixed = structuredClone(input.board.fixedTraces)
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()

  expect(solver.error).toBeNull()
  const traces = solver.getOutput()
  expect(traces).toHaveLength(pointPairs.length)
  const contacts = new Set(
    [...traces, ...input.board.fixedTraces].flatMap(
      (trace) => trace.connectsTo ?? [],
    ),
  )
  for (const connection of input.board.connections) {
    for (const terminal of connection.pointsToConnect) {
      const id = terminal.pcb_port_id ?? terminal.pointId
      if (!id) throw Error("The STM32 fixture has an unnamed terminal")
      expect(contacts).toContain(id)
    }
  }
  expect(input.board.fixedTraces).toEqual(fixed)
  const graphics = solver.visualize()
  const { minX, maxY } = getBounds(graphics)
  graphics.texts = [
    {
      x: minX,
      y: maxY + 5,
      text: "STM32MP157: native connection routing",
      fontSize: 1,
      anchorSide: "center_left",
    },
    {
      x: minX,
      y: maxY + 3,
      text: `${input.board.connections.length} nets, ${traces.length} generated branches; ${fixed.length} supplied traces preserved`,
      fontSize: 0.65,
      anchorSide: "center_left",
    },
    {
      x: minX,
      y: maxY + 1.5,
      text: "Blue: generated copper. Grey: supplied copper.",
      fontSize: 0.65,
      anchorSide: "center_left",
    },
  ]
  await expect(
    getSvgFromGraphicsObject(graphics, {
      backgroundColor: "white",
      includeTextLabels: false,
      svgWidth: 1200,
      svgHeight: 1000,
    }),
  ).toMatchSvgSnapshot(import.meta.path)
})
