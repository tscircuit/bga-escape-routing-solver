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
  const board = { ...native.board, fixedTraces }

  for (const terminalRouting of ["start_on_pad", "reserve_vias"] as const) {
    const solver = new BgaEscapeRoutingSolver({
      ...native,
      terminalRouting,
      board,
    })

    solver.solve()
    expect(solver.error).toBeNull()
    expect(solver.stats.reservedEscapes).toBe(0)
    expect(solver.getOutput()).toEqual([])
  }

  // An explicit extra branch still conflicts with the supplied copper.
  const extra = new BgaEscapeRoutingSolver({ ...native, pointPairs, board })

  extra.solve()
  expect(extra.failure).toBe("incomplete_point_pairs")
  expect(fixedTraces).toEqual(before)
})
