import { expect, test } from "bun:test"
import {
  BgaEscapeRoutingSolver,
  type BgaRoutingBoard,
  type BgaTrace,
} from "lib"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { getBgaRoutingGraphics } from "lib/bga-escape-routing/getBgaRoutingGraphics"
import { twoPadEscape } from "./fixtures/two-pad-escape"

test("fixed blind and buried vias only occupy wire masks on their spanned barrel layers", (): void => {
  const blindVia: BgaTrace = {
    type: "pcb_trace",
    pcb_trace_id: "fixed_blind_via",
    connection_name: "DATA_BLIND",
    route: [
      {
        route_type: "via",
        x: 0,
        y: 0,
        from_layer: "top",
        to_layer: "inner1",
        layers: ["top", "inner1"],
        via_diameter: 0.3,
        via_hole_diameter: 0.2,
      },
    ],
  }
  const buriedVia: BgaTrace = {
    type: "pcb_trace",
    pcb_trace_id: "fixed_buried_via",
    connection_name: "DATA_BURIED",
    route: [
      {
        route_type: "via",
        x: 0.8,
        y: 0,
        from_layer: "inner1",
        to_layer: "inner2",
        layers: ["inner1", "inner2"],
        via_diameter: 0.3,
        via_hole_diameter: 0.2,
      },
    ],
  }
  const explicitThroughVia: BgaTrace = {
    type: "pcb_trace",
    pcb_trace_id: "fixed_through_via",
    connection_name: "DATA_THROUGH",
    route: [
      {
        route_type: "via",
        x: -0.8,
        y: 0,
        from_layer: "top",
        to_layer: "bottom",
        layers: ["top", "bottom"],
        via_diameter: 0.3,
        via_hole_diameter: 0.2,
      },
    ],
  }

  const board: BgaRoutingBoard = {
    ...twoPadEscape.board,
    minTraceWidth: 0.1,
    traceClearance: 0.05,
    via: { padDiameter: 0.3, holeDiameter: 0.2 },
    obstacles: [],
    fixedTraces: [blindVia, buriedVia, explicitThroughVia],
  }
  const grid = new BgaRoutingGrid({ ...twoPadEscape, board })
  const copper = new BgaRoutingCopper(grid, board)
  const wireMask = copper.wires.get(0.1)!

  // Blind via (top -> inner1): occupies top (0) and inner1 (1), leaves inner2 (2) and bottom (3) clear
  expect(wireMask[grid.getCell({ x: 0, y: 0 }, 0)!]).toBe(-1)
  expect(wireMask[grid.getCell({ x: 0, y: 0 }, 1)!]).toBe(-1)
  expect(wireMask[grid.getCell({ x: 0, y: 0 }, 2)!]).toBe(0)
  expect(wireMask[grid.getCell({ x: 0, y: 0 }, 3)!]).toBe(0)
  // A new through-via would still physically collide with the blind barrel
  expect(copper.canPlaceVia(grid.getCell({ x: 0, y: 0 }, 0)!, 1)).toBe(false)

  // Buried via (inner1 -> inner2): occupies inner1 (1) and inner2 (2), leaves top (0) and bottom (3) clear
  expect(wireMask[grid.getCell({ x: 0.8, y: 0 }, 0)!]).toBe(0)
  expect(wireMask[grid.getCell({ x: 0.8, y: 0 }, 1)!]).toBe(-1)
  expect(wireMask[grid.getCell({ x: 0.8, y: 0 }, 2)!]).toBe(-1)
  expect(wireMask[grid.getCell({ x: 0.8, y: 0 }, 3)!]).toBe(0)
  expect(copper.canPlaceVia(grid.getCell({ x: 0.8, y: 0 }, 0)!, 1)).toBe(false)

  // Explicit through-via (top -> bottom): spans every layer contiguously
  for (const layer of [0, 1, 2, 3]) {
    expect(wireMask[grid.getCell({ x: -0.8, y: 0 }, layer)!]).toBe(-1)
  }

  // Graphics should annotate each via with its physical barrel layers
  const graphics = getBgaRoutingGraphics({
    board,
    countedTerminals: [],
    reservedEscapes: [],
    routes: [],
  })
  const blindCircles = graphics.circles?.filter(
    (circle) => circle.label === "DATA_BLIND",
  )
  const buriedCircles = graphics.circles?.filter(
    (circle) => circle.label === "DATA_BURIED",
  )
  const throughCircles = graphics.circles?.filter(
    (circle) => circle.label === "DATA_THROUGH",
  )
  expect(blindCircles?.map((c) => c.layer)).toEqual(["z0,1", "z0,1"])
  expect(buriedCircles?.map((c) => c.layer)).toEqual(["z1,2", "z1,2"])
  expect(throughCircles?.map((c) => c.layer)).toEqual(["z0,1,2,3", "z0,1,2,3"])
})

test("solver can route on inner2 beneath a wall of fixed top-to-inner1 blind vias", (): void => {
  const blindViaWall: BgaTrace[] = []
  for (let y = -1.6; y <= 1.601; y += 0.4) {
    blindViaWall.push({
      type: "pcb_trace",
      pcb_trace_id: `blind_wall_${y.toFixed(2)}`,
      connection_name: "WALL",
      route: [
        {
          route_type: "via",
          x: 0,
          y: Number(y.toFixed(2)),
          from_layer: "top",
          to_layer: "inner1",
          layers: ["top", "inner1"],
          via_diameter: 0.35,
          via_hole_diameter: 0.2,
        },
      ],
    })
  }
  const board: BgaRoutingBoard = {
    bounds: { minX: -2, maxX: 2, minY: -1.8, maxY: 1.8 },
    layerCount: 4,
    minTraceWidth: 0.1,
    traceClearance: 0.1,
    viaToPadClearance: 0.1,
    via: { padDiameter: 0.35, holeDiameter: 0.2 },
    obstacles: [
      {
        type: "rect",
        shape: "circle",
        center: { x: -1, y: 0 },
        width: 0.3,
        height: 0.3,
        layers: ["top"],
        connectedTo: ["SIG", "p1"],
      },
      {
        type: "rect",
        shape: "circle",
        center: { x: 1, y: 0 },
        width: 0.3,
        height: 0.3,
        layers: ["top"],
        connectedTo: ["SIG", "p2"],
      },
    ],
    connections: [
      {
        name: "SIG",
        pointsToConnect: [
          { x: -1, y: 0, layer: "top", pcb_port_id: "p1" },
          { x: 1, y: 0, layer: "top", pcb_port_id: "p2" },
        ],
      },
    ],
    fixedTraces: blindViaWall,
  }

  const solver = new BgaEscapeRoutingSolver({
    board,
    bga: { center: { x: 0, y: 0 }, pitch: 0.8 },
    signalLayers: [1, 2],
    pointPairs: [
      {
        name: "SIG_pair",
        rootConnectionName: "SIG",
        pointsToConnect: [
          { x: -1, y: 0, layer: "top", pcb_port_id: "p1" },
          { x: 1, y: 0, layer: "top", pcb_port_id: "p2" },
        ],
      },
    ],
  })
  solver.solve()
  expect(solver.solved).toBe(true)
  expect(solver.failed).toBe(false)
  const [trace] = solver.getOutput()
  expect(
    trace?.route.some(
      (segment) => segment.route_type === "wire" && segment.layer === "inner2",
    ),
  ).toBe(true)
})
