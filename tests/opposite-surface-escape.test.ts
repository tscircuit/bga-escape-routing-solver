import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("opposite pads share one through via without moving either port", (): void => {
  const input = structuredClone(twoPadEscape)
  input.signalLayers.push(3)
  input.board.obstacles[1]!.layers = ["bottom"]
  input.board.connections[0]!.pointsToConnect[1]!.layer = "bottom"
  const solver = new BgaEscapeRoutingSolver(input)
  solver.solve()

  const [trace] = solver.getOutput()
  expect(trace!.connectsTo).toEqual(["port_0", "port_1"])
  const route = trace!.route
  expect(route[0]).toMatchObject({
    x: -0.8,
    y: 0,
    layer: "top",
    start_pcb_port_id: "port_0",
  })
  expect(route.at(-1)).toMatchObject({
    x: 0.8,
    y: 0,
    layer: "bottom",
    end_pcb_port_id: "port_1",
  })
  expect(route.filter((p) => p.route_type === "via")).toEqual([
    expect.objectContaining({
      from_layer: "top",
      to_layer: "bottom",
      via_diameter: input.board.via.padDiameter,
      via_hole_diameter: input.board.via.holeDiameter,
    }),
  ])
})
