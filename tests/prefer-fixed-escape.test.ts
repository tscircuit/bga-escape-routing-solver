import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("uses the fixed barrel when either reserved site could join the pads", (): void => {
  const input = structuredClone(twoPadEscape)
  input.signalLayers.push(3)
  input.board.obstacles[1]!.layers = ["bottom"]
  input.board.connections[0]!.pointsToConnect[1]!.layer = "bottom"
  input.board.fixedTraces.push({
    type: "pcb_trace",
    pcb_trace_id: "existing_clock_via",
    connection_name: "CLOCK",
    route: [
      {
        route_type: "via",
        x: -1.1,
        y: -0.05,
        from_layer: "top",
        to_layer: "bottom",
      },
    ],
  })
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()

  const [trace] = solver.getOutput()
  const vias = trace!.route.filter((p) => p.route_type === "via")
  expect(vias).toHaveLength(1)
  expect(vias[0]!.x).toBeCloseTo(-1.1, 9)
  expect(vias[0]!.y).toBeCloseTo(-0.05, 9)
})
