import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, type BgaEscapeRoutingSolverInput } from "lib"
import capture from "./fixtures/stm32mp157-ddr.json"

test("routes the original STM32 nets without a caller-supplied spanning tree", (): void => {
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
})
