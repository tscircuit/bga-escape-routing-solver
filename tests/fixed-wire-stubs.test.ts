import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, type BgaTrace } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("same-net stubs need an explicit connection before they form one component", (): void => {
  const { board, bga, signalLayers } = structuredClone(twoPadEscape)
  const wire = {
    route_type: "wire",
    y: 0,
    layer: "top",
    width: board.minTraceWidth,
  } as const
  const left: BgaTrace = {
    type: "pcb_trace",
    connection_name: "CLOCK",
    pcb_trace_id: "clock_left",
    route: [
      { ...wire, x: -0.8, start_pcb_port_id: "port_0" },
      { ...wire, x: -0.4 },
    ],
  }
  const right: BgaTrace = {
    type: "pcb_trace",
    connection_name: "CLOCK",
    pcb_trace_id: "clock_right",
    route: [
      { ...wire, x: 0.4 },
      { ...wire, x: 0.8, end_pcb_port_id: "port_1" },
    ],
  }
  const bridge: BgaTrace = {
    type: "pcb_trace",
    connection_name: "CLOCK",
    pcb_trace_id: "clock_bridge",
    connectsTo: [left.pcb_trace_id, right.pcb_trace_id],
    route: [
      { ...wire, x: -0.4 },
      { ...wire, x: 0.4 },
    ],
  }
  const input = {
    board,
    bga,
    signalLayers,
    pointPairs: [],
    terminalRouting: "start_on_pad" as const,
  }
  board.fixedTraces = [left, right]
  const incomplete = new BgaEscapeRoutingSolver(input)
  incomplete.solve()
  expect(incomplete.failure).toBe("incomplete_point_pairs")
  expect(() => incomplete.getOutput()).toThrow()

  for (const traces of [
    [left, right, bridge],
    [bridge, right, left],
  ]) {
    board.fixedTraces = traces
    const joined = new BgaEscapeRoutingSolver(input)
    joined.solve()
    expect(joined.error).toBeNull()
    expect(joined.getOutput()).toEqual([])
  }
})
