import { expect, test } from "bun:test"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("a pad shared by conflicting nets stays blocked across reroutes", (): void => {
  const input = structuredClone(twoPadEscape)
  const { board } = input
  board.connections.push({ name: "DATA", pointsToConnect: [] })
  const pad = board.obstacles[0]!
  pad.connectedTo.push("bridge")
  board.obstacles.push({ ...pad, connectedTo: ["bridge", "DATA"] })

  const grid = new BgaRoutingGrid(input)
  const copper = new BgaRoutingCopper(grid, board)
  const cell = grid.getCell(pad.center, 0)!
  const wires = copper.wires.get(board.minTraceWidth)!
  expect(wires[cell]).toBe(-1)
  copper.markBoard()
  expect(wires[cell]).toBe(-1)
})
