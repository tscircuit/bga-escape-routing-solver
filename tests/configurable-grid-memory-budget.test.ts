import { expect, test } from "bun:test"
import type { BgaEscapeRoutingSolverInput } from "lib"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import capture from "./fixtures/stm32mp157-ddr.json"

test("the caller can bound grid memory without changing the STM32 geometry", (): void => {
  const input = capture as BgaEscapeRoutingSolverInput
  const before = structuredClone(input)
  const defaultGrid = new BgaRoutingGrid(input)
  expect(defaultGrid.gridMemoryBudgetBytes).toBe(128 * 1024 * 1024)
  expect(defaultGrid.fitsMemoryBudget()).toBe(true)
  const constrainedGrid = new BgaRoutingGrid({
    ...input,
    gridMemoryBudgetBytes: 1,
  })
  expect(constrainedGrid.fitsMemoryBudget()).toBe(false)
  const largerGrid = new BgaRoutingGrid({
    ...input,
    gridMemoryBudgetBytes: 512 * 1024 * 1024,
  })
  expect(largerGrid.gridMemoryBudgetBytes).toBe(512 * 1024 * 1024)
  expect(largerGrid.fitsMemoryBudget()).toBe(true)
  expect(largerGrid.cellCount).toBe(defaultGrid.cellCount)
  expect(largerGrid.origin).toEqual(defaultGrid.origin)
  expect(input).toEqual(before)
})
