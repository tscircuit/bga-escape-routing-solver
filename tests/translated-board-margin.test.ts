import { expect, test } from "bun:test"
import { BgaEscapeRoutingSolver, hasLocalThroughViaEscapes } from "lib"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("keeps terminals on the inclusive grid margins when the board moves", () => {
  for (const offset of [0, 6]) {
    const connections = [
      {
        name: "CLOCK",
        pointsToConnect: [
          { x: offset - 1.6, y: offset - 1.6, layer: "top", pcb_port_id: "a" },
          { x: offset + 1.6, y: offset + 1.6, layer: "top", pcb_port_id: "b" },
        ],
      },
    ]
    const input = {
      board: {
        ...twoPadEscape.board,
        bounds: {
          minX: offset - 2,
          maxX: offset + 2,
          minY: offset - 2,
          maxY: offset + 2,
        },
        minBoardEdgeClearance: 0.2,
        via: { padDiameter: 0.4, holeDiameter: 0.2 },
        fixedTraces: [],
        obstacles: [],
        connections,
      },
      pointPairs: connections,
      signalLayers: [0, 1, 2, 3],
      bga: { center: { x: offset, y: offset }, pitch: 0.8 },
    }

    expect(hasLocalThroughViaEscapes(input)).toBe(true)
    const solver = new BgaEscapeRoutingSolver(input)
    solver.solve()
    expect(solver.getOutput()).toHaveLength(1)

    // A real increase in clearance must still exclude the same terminals.
    input.board.minBoardEdgeClearance = 0.2001
    expect(hasLocalThroughViaEscapes(input)).toBe(false)
  }
})
