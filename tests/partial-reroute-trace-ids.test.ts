import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("extending a routed net keeps every fixed and new trace addressable by ID", (): void => {
  const { board, bga, signalLayers } = structuredClone(twoPadEscape)
  const input = {
    board,
    bga,
    signalLayers,
    terminalRouting: "start_on_pad" as const,
  }
  const first = new BgaEscapeRoutingSolver(input)
  first.solve()
  const clock = first.getOutput()[0]!
  expect(clock.pcb_trace_id).toBe("bga_CLOCK_0")
  board.fixedTraces.push(clock)
  const fixedTraces = structuredClone(board.fixedTraces)

  // The first branch stays on the board while two more pads join CLOCK.
  board.connections[0]!.pointsToConnect.push(
    { x: -0.8, y: 0.8, layer: "top", pcb_port_id: "port_2" },
    { x: 0.8, y: 0.8, layer: "top", pcb_port_id: "port_3" },
  )
  const extended = new BgaEscapeRoutingSolver(input)
  extended.solve()
  const added = extended.getOutput()
  expect(added).toHaveLength(2)
  const traces = [...board.fixedTraces, ...added]
  const byId = new Map(traces.map((trace) => [trace.pcb_trace_id, trace]))
  expect(byId.size).toBe(traces.length)
  expect(byId.get(clock.pcb_trace_id)).toEqual(clock)
  expect(board.fixedTraces).toEqual(fixedTraces)
  const ports = added.flatMap((trace) => trace.connectsTo!)
  expect(ports).toContain("port_2")
  expect(ports).toContain("port_3")
  const ids = added.map((trace) => trace.pcb_trace_id)
  expect(extended.getOutput().map((trace) => trace.pcb_trace_id)).toEqual(ids)

  // Retain the first extension as well. Its replacement ID is now occupied.
  board.fixedTraces.push(...added)
  board.connections[0]!.pointsToConnect.push({
    x: 0,
    y: -0.6,
    layer: "top",
    pcb_port_id: "port_4",
  })
  const last = new BgaEscapeRoutingSolver(input)
  last.solve()
  const remaining = last.getOutput()
  expect(remaining).toHaveLength(1)
  expect(remaining[0]!.connectsTo).toContain("port_4")
  expect(byId.has(remaining[0]!.pcb_trace_id)).toBe(false)
})
