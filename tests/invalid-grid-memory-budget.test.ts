import { expect, test } from "bun:test"
import type { BgaEscapeRoutingSolverInput } from "lib"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import capture from "./fixtures/stm32mp157-ddr.json"

test("invalid grid memory limits fail before routing begins", (): void => {
  const input = capture as BgaEscapeRoutingSolverInput
  for (const gridMemoryBudgetBytes of [
    0,
    -1,
    0.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ]) {
    expect(
      () => new BgaRoutingGrid({ ...input, gridMemoryBudgetBytes }),
    ).toThrow("positive integer number of bytes")
  }
})
