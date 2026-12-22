import { expect, test } from "bun:test"
import { cellsPerBallPitch } from "lib"
import { findTerminalEscape } from "lib/bga-escape-routing/findTerminalEscape"
import { getCapturedTerminal } from "./fixtures/getCapturedTerminal"

test("keeps the nearest distant escape and excludes a disconnected ButterStick barrel", (): void => {
  const { terminal, copper } = getCapturedTerminal(
    "butterstick-existing-clock-via.json.gz",
    "pcb_port_580",
  )
  const barrels = copper.getReusableViaSites(terminal.owner)
  expect(barrels.size).toBe(2)

  const sites = findTerminalEscape({ terminal, countSites: true }, copper)
  const reservation = findTerminalEscape(
    { terminal, countSites: false },
    copper,
  )
  expect(sites.count).toBe(1)
  expect(sites.distance).toBeGreaterThan(3 * cellsPerBallPitch)
  expect(sites.distance).toBe(reservation.distance)
  expect(barrels.has(reservation.escape!.viaSite)).toBe(true)
})
