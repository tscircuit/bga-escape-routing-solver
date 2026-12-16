import { GenericSolverDebugger } from "@tscircuit/solver-utils/react"
import { BgaEscapeRoutingSolver, type BgaEscapeRoutingSolverInput } from "lib"
import capture from "tests/fixtures/stm32mp157-ddr.json"

const { pointPairs, ...input } = capture as BgaEscapeRoutingSolverInput

export default (
  <GenericSolverDebugger
    createSolver={() => new BgaEscapeRoutingSolver(input)}
  />
)
