import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, type BgaTrace } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a fully supplied native net needs no additional branch", (): void => {
  const supplied: BgaTrace = {
    type: "pcb_trace",
    pcb_trace_id: "clock",
    connection_name: "CLOCK",
    connectsTo: ["port_0", "port_1"],
    route: twoPadEscape.board.connections[0]!.pointsToConnect.map((point) => ({
      ...point,
      route_type: "wire",
      layer: point.layer!,
      width: twoPadEscape.board.minTraceWidth,
    })),
  }
  const { pointPairs, ...native } = twoPadEscape
  const fixedTraces = [...native.board.fixedTraces, supplied]
  const before = structuredClone(fixedTraces)
  const solver = new BgaEscapeRoutingSolver({
    ...native,
    terminalRouting: "start_on_pad",
    board: { ...native.board, fixedTraces },
  })
  solver.solve()

  expect(solver.error).toBeNull()
  expect(solver.getOutput()).toEqual([])
  expect(fixedTraces).toEqual(before)
})
