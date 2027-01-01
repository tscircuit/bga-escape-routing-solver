import { expect, test } from "bun:test"
import { BgaRoutingCopper } from "lib/bga-escape-routing/BgaRoutingCopper"
import { BgaRoutingGrid } from "lib/bga-escape-routing/BgaRoutingGrid"
import { isBgaWireSegmentClear } from "lib/bga-escape-routing/isBgaWireSegmentClear"
import { getLayerIndex } from "lib/bga-escape-routing/routingLayers"
import { twoPadEscape } from "./fixtures/two-pad-escape"

const layer = "inner1"
const owner = 1
const foreignOwner = 99
const width = twoPadEscape.board.minTraceWidth

function setup() {
  const input = structuredClone(twoPadEscape)
  const grid = new BgaRoutingGrid(input)
  const copper = new BgaRoutingCopper(grid, input.board)
  return { grid, copper }
}

function wireAt(
  grid: BgaRoutingGrid,
  {
    column,
    row,
    wireLayer = layer,
  }: { column: number; row: number; wireLayer?: string },
) {
  const { x, y } = grid.getPoint(row * grid.columns + column)
  return { route_type: "wire" as const, x, y, width, layer: wireLayer }
}

function occupyCell(
  grid: BgaRoutingGrid,
  copper: BgaRoutingCopper,
  {
    column,
    row,
    cellOwner,
  }: { column: number; row: number; cellOwner: number },
) {
  const z = getLayerIndex(layer, grid.layerCount)
  const cell = z * grid.layerSize + row * grid.columns + column
  const mask = copper.wires.get(width)
  if (!mask) throw new Error(`missing wire mask for width ${width}`)
  mask[cell] = cellOwner
}

test("a horizontal segment must reject an occupied destination grid cell", (): void => {
  const { grid, copper } = setup()
  occupyCell(grid, copper, { column: 14, row: 22, cellOwner: foreignOwner })
  const from = wireAt(grid, { column: 10, row: 22 })
  const to = wireAt(grid, { column: 14, row: 22 })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(false)
})

test("a vertical segment must reject an occupied destination grid cell", (): void => {
  const { grid, copper } = setup()
  occupyCell(grid, copper, { column: 10, row: 26, cellOwner: foreignOwner })
  const from = wireAt(grid, { column: 10, row: 22 })
  const to = wireAt(grid, { column: 10, row: 26 })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(false)
})

test("a diagonal segment must reject an occupied destination grid cell", (): void => {
  const { grid, copper } = setup()
  occupyCell(grid, copper, { column: 14, row: 26, cellOwner: foreignOwner })
  const from = wireAt(grid, { column: 10, row: 22 })
  const to = wireAt(grid, { column: 14, row: 26 })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(false)
})

test("a degenerate segment must reject its occupied grid cell", (): void => {
  const { grid, copper } = setup()
  occupyCell(grid, copper, { column: 12, row: 24, cellOwner: foreignOwner })
  const from = wireAt(grid, { column: 12, row: 24 })
  const to = wireAt(grid, { column: 12, row: 24 })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(false)
})

test("a segment is clear when the destination grid cell is empty", (): void => {
  const { grid, copper } = setup()
  const from = wireAt(grid, { column: 10, row: 22 })
  const to = wireAt(grid, { column: 14, row: 22 })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(true)
})

test("a segment is clear when the destination grid cell belongs to the same owner", (): void => {
  const { grid, copper } = setup()
  occupyCell(grid, copper, { column: 14, row: 22, cellOwner: owner })
  const from = wireAt(grid, { column: 10, row: 22 })
  const to = wireAt(grid, { column: 14, row: 22 })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(true)
})

test("a cross-layer segment must be rejected", (): void => {
  const { grid, copper } = setup()
  const from = wireAt(grid, { column: 10, row: 22, wireLayer: "top" })
  const to = wireAt(grid, { column: 14, row: 22, wireLayer: "bottom" })
  expect(isBgaWireSegmentClear({ from, to, owner }, copper)).toBe(false)
})

test("a segment with an unregistered trace width must be rejected", (): void => {
  const { grid, copper } = setup()
  const unregistered = { ...wireAt(grid, { column: 10, row: 22 }), width: 0.5 }
  const to = { ...wireAt(grid, { column: 14, row: 22 }), width: 0.5 }
  expect(isBgaWireSegmentClear({ from: unregistered, to, owner }, copper)).toBe(
    false,
  )
})
