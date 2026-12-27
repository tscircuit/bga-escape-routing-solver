import { expect, test } from "bun:test"
import "bun-match-svg"
import { getSvgFromGraphicsObject } from "graphics-debug"
import { BgaEscapeRoutingSolver } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("routes only the missing branch when fixed wires carry their own port IDs", async (): Promise<void> => {
  const { board, bga, signalLayers } = structuredClone(twoPadEscape)
  const input = {
    board,
    bga,
    signalLayers,
    terminalRouting: "start_on_pad" as const,
  }
  const first = new BgaEscapeRoutingSolver(input)
  first.solve()
  const [clock] = first.getOutput()
  if (!clock) throw new Error("Expected a clock trace")
  // Circuit JSON retains the wire endpoints without the router's connectsTo.
  board.fixedTraces.push({
    type: "pcb_trace",
    pcb_trace_id: "fixed_clock",
    connection_name: clock.connection_name,
    route: clock.route,
  })
  const before = structuredClone(board.fixedTraces)

  const pads = board.connections[0]!.pointsToConnect
  const third = { x: 0.8, y: 0.8, layer: "top", pcb_port_id: "port_2" }
  pads.push(third)
  board.obstacles.push({
    ...board.obstacles[1]!,
    center: { x: third.x, y: third.y },
    connectedTo: [third.pcb_port_id],
  })

  const native = new BgaEscapeRoutingSolver(input)
  native.solve()
  expect(native.getOutput().map((trace) => trace.connectsTo)).toEqual([
    ["port_1", "port_2"],
  ])

  const explicit = new BgaEscapeRoutingSolver({
    ...input,
    pointPairs: [
      {
        name: "last_leg",
        rootConnectionName: "CLOCK",
        pointsToConnect: [pads[1]!, third],
      },
    ],
  })
  explicit.solve()
  expect(explicit.error).toBeNull()
  expect(explicit.getOutput()).toMatchObject([
    { connection_name: "last_leg", connectsTo: ["port_1", "port_2"] },
  ])
  expect(board.fixedTraces).toEqual(before)
  await expect(
    getSvgFromGraphicsObject(explicit.visualize(), {
      backgroundColor: "white",
    }),
  ).toMatchSvgSnapshot(import.meta.path)
})
