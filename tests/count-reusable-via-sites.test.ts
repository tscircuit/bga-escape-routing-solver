import { expect, spyOn, test } from "bun:test"
import FlatQueue from "flatqueue"
import { cellsPerBallPitch } from "lib"
import { findTerminalEscape } from "lib/bga-escape-routing/findTerminalEscape"
import { getCapturedTerminal } from "./fixtures/getCapturedTerminal"

test("counts both i.MX6 barrels without a weighted search to the distant one", (): void => {
  const { terminal, copper } = getCapturedTerminal(
    "imx6-native-fixed-copper.json.gz",
    "pcb_port_255",
  )
  expect(copper.getReusableViaSites(terminal.owner).size).toBe(2)

  const pops = spyOn(FlatQueue.prototype, "pop")
  try {
    const sites = findTerminalEscape({ terminal, countSites: true }, copper)
    expect(sites.count).toBe(2)
    expect(sites.distance).toBeCloseTo(8 * Math.SQRT2)
    // Budget heap operations by the three-pitch neighborhood, independent of CPU speed.
    const localDiameter = 2 * 3 * cellsPerBallPitch + 1
    expect(pops.mock.calls.length).toBeLessThan(localDiameter ** 2)
  } finally {
    pops.mockRestore()
  }
})
