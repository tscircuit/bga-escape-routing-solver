import {
  pointToSegmentDistance,
  segmentToSegmentMinDistance,
} from "@tscircuit/math-utils"
import { getPadGeometry } from "./getPadGeometry"
import type {
  BgaConnectivityKey,
  BoardPoint,
  BgaRoutingBoard,
  BgaTrace,
} from "./types"
import { getLayerIndex } from "./routingLayers"
import type { BgaRoutingGrid } from "./BgaRoutingGrid"

export type CopperPrimitive = {
  bounds: BgaRoutingBoard["bounds"]
  distance: (x: number, y: number) => number
  segmentDistance: (a: BoardPoint, b: BoardPoint) => number
  layers: number[]
  wireClearance: number
  viaClearance: number
  pad?: boolean
  owner: number
}
const foreignCopper = -1
export const geometryTolerance = 1e-8
type ViaSiteId = number

/** Occupancy is shared by nets until two distinct owners cover the same cell. */
export class BgaRoutingCopper {
  readonly primitivesByLayer: CopperPrimitive[][]
  readonly wires = new Map<number, Int32Array>()
  /** Zero is clear, a positive owner can reuse its exact barrel, -1 is blocked. */
  readonly viaKeepout: Int32Array
  readonly viaPadOwners: Int32Array
  readonly via: BgaRoutingBoard["via"]
  readonly clearance: number
  private readonly layers: number[]
  private readonly existingViaOwners = new Map<ViaSiteId, number>()
  private readonly ownerByConnectivityKey = new Map<
    BgaConnectivityKey,
    number
  >()

  constructor(
    readonly grid: BgaRoutingGrid,
    readonly board: BgaRoutingBoard,
  ) {
    this.via = board.via
    this.clearance = board.traceClearance
    this.primitivesByLayer = Array.from({ length: grid.layerCount }, () => [])
    this.layers = Array.from({ length: grid.layerCount }, (_, layer) => layer)
    for (const [index, connection] of board.connections.entries()) {
      for (const id of [
        connection.name,
        connection.source_trace_id,
        connection.rootConnectionName,
        ...(connection.__rootConnectionNames ?? []),
      ])
        if (id !== undefined) this.ownerByConnectivityKey.set(id, index + 1)
      for (const point of connection.pointsToConnect) {
        if (point.pointId)
          this.ownerByConnectivityKey.set(point.pointId, index + 1)
        if (point.pcb_port_id)
          this.ownerByConnectivityKey.set(point.pcb_port_id, index + 1)
      }
      const width = grid.widthByConnectionName.get(connection.name)!
      if (!this.wires.has(width))
        this.wires.set(width, new Int32Array(grid.cellCount))
    }
    this.viaKeepout = new Int32Array(grid.layerSize)
    this.viaPadOwners = new Int32Array(grid.layerSize)
    this.resolvePadOwners()
    this.markBoard()
  }

  /** Each pad links its connectivity keys. Resolve the whole group before
   * marking any copper so neither pad order nor reroutes change ownership. */
  private resolvePadOwners(): void {
    const neighbors = new Map<BgaConnectivityKey, BgaConnectivityKey[]>()
    for (const { connectedTo } of this.board.obstacles) {
      if (connectedTo.length < 2) continue
      const first = connectedTo[0]!
      if (!neighbors.has(first)) neighbors.set(first, [])
      for (const key of connectedTo.slice(1)) {
        if (!neighbors.has(key)) neighbors.set(key, [])
        neighbors.get(first)!.push(key)
        neighbors.get(key)!.push(first)
      }
    }

    for (const start of neighbors.keys()) {
      const group = new Set([start])
      let owner: number | undefined
      // Set iteration also visits newly discovered keys, once per key.
      for (const key of group) {
        for (const neighbor of neighbors.get(key)!) group.add(neighbor)
        neighbors.delete(key)
        const known = this.ownerByConnectivityKey.get(key)
        if (known === undefined) continue
        if (owner === undefined) owner = known
        else if (owner !== known) owner = foreignCopper
      }
      if (owner === undefined) continue
      for (const key of group) this.ownerByConnectivityKey.set(key, owner)
    }
  }

  /** Clear all routed copper and mark the board's pads and fixed traces again
   * in the same buffers. */
  markBoard(): void {
    for (const layer of this.primitivesByLayer) layer.length = 0
    for (const mask of this.wires.values()) mask.fill(0)
    this.viaKeepout.fill(0)
    this.viaPadOwners.fill(0)
    this.existingViaOwners.clear()
    for (const obstacle of this.board.obstacles) {
      const [key] = obstacle.connectedTo
      const owner =
        key === undefined ? undefined : this.ownerByConnectivityKey.get(key)
      this.mark({
        ...getPadGeometry(obstacle),
        owner: owner ?? foreignCopper,
        layers: obstacle.layers.map((layer) =>
          getLayerIndex(layer, this.grid.layerCount),
        ),
        wireClearance: this.clearance,
        viaClearance:
          this.via.padDiameter / 2 +
          this.board.viaToPadClearance +
          geometryTolerance,
        pad: true,
      })
    }
    for (const trace of this.board.fixedTraces) {
      let owner = this.ownerByConnectivityKey.get(trace.connection_name)
      if (owner === undefined && trace.source_trace_id)
        owner = this.ownerByConnectivityKey.get(trace.source_trace_id)
      this.markRoute(trace.route, owner ?? foreignCopper)
      if (owner === undefined || owner === foreignCopper) continue
      for (const point of trace.route) {
        if (point.route_type !== "via") continue
        if (
          (point.layers !== undefined &&
            (!point.layers.includes("top") ||
              !point.layers.includes("bottom"))) ||
          Math.abs(
            (point.via_diameter ?? this.via.padDiameter) - this.via.padDiameter,
          ) > geometryTolerance ||
          Math.abs(
            (point.via_hole_diameter ?? this.via.holeDiameter) -
              this.via.holeDiameter,
          ) > geometryTolerance
        )
          continue
        const site = this.grid.getCell(point, 0)
        if (site === undefined) continue
        const center = this.grid.getPoint(site)
        if (
          Math.hypot(center.x - point.x, center.y - point.y) < geometryTolerance
        )
          this.existingViaOwners.set(site, owner)
      }
    }
  }

  private mark(primitive: CopperPrimitive): void {
    for (const layer of primitive.layers)
      this.primitivesByLayer[layer]!.push(primitive)
    const { bounds, owner } = primitive
    const { columns, rows, origin, step, layerSize } = this.grid
    // Leave a small numerical margin on the routing grid, including inside pad channels.
    const wireMasks = [...this.wires].map(([width, mask]) => ({
      mask,
      distance: width / 2 + primitive.wireClearance + step / 25,
    }))
    const reach = Math.max(
      primitive.viaClearance,
      ...wireMasks.map((wire) => wire.distance),
    )
    const firstColumn = Math.max(
      0,
      Math.floor((bounds.minX - reach - origin.x) / step),
    )
    const lastColumn = Math.min(
      columns - 1,
      Math.ceil((bounds.maxX + reach - origin.x) / step),
    )
    const firstRow = Math.max(
      0,
      Math.floor((bounds.minY - reach - origin.y) / step),
    )
    const lastRow = Math.min(
      rows - 1,
      Math.ceil((bounds.maxY + reach - origin.y) / step),
    )
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstColumn; col <= lastColumn; col++) {
        const distance = primitive.distance(
          origin.x + col * step,
          origin.y + row * step,
        )
        const site = row * columns + col
        if (distance < primitive.viaClearance - geometryTolerance) {
          if (primitive.pad) {
            const previous = this.viaPadOwners[site]!
            this.viaPadOwners[site] =
              !previous || previous === owner ? owner : foreignCopper
            if (distance < this.via.holeDiameter / 2 + geometryTolerance)
              this.viaKeepout[site] = foreignCopper
          } else {
            const previous = this.viaKeepout[site]!
            this.viaKeepout[site] =
              !previous || previous === owner ? owner : foreignCopper
          }
        }
        for (const wire of wireMasks) {
          if (distance >= wire.distance - geometryTolerance) continue
          for (const layer of primitive.layers) {
            const cell = layer * layerSize + site
            const previous = wire.mask[cell]!
            wire.mask[cell] =
              !previous || previous === owner ? owner : foreignCopper
          }
        }
      }
    }
  }

  markRoute(route: BgaTrace["route"], owner: number): void {
    for (const [index, point] of route.entries()) {
      if (point.route_type === "via") {
        const padDiameter = point.via_diameter ?? this.via.padDiameter
        const holeDiameter = point.via_hole_diameter ?? this.via.holeDiameter
        const holeClearance =
          this.board.minViaHoleEdgeToViaHoleEdgeClearance ?? 0
        this.mark({
          owner,
          bounds: {
            minX: point.x,
            maxX: point.x,
            minY: point.y,
            maxY: point.y,
          },
          distance: (x, y) => Math.hypot(x - point.x, y - point.y),
          segmentDistance: (a, b) => pointToSegmentDistance(point, a, b),
          layers: this.layers,
          wireClearance: Math.max(
            padDiameter / 2 + this.clearance,
            holeDiameter / 2 + (this.board.minTraceToHoleEdgeClearance ?? 0),
          ),
          viaClearance:
            Math.max(
              (padDiameter + this.via.padDiameter) / 2 +
                (this.board.minPadEdgeToPadEdgeClearance ?? this.clearance),
              (holeDiameter + this.via.holeDiameter) / 2 + holeClearance,
            ) + geometryTolerance,
        })
      } else if (point.route_type === "wire") {
        const end = route[index + 1]
        if (end?.route_type !== "wire" || point.layer !== end.layer) continue
        const { x: startX, y: startY } = point
        const dx = end.x - startX
        const dy = end.y - startY
        const squaredLength = dx * dx + dy * dy
        const width = Math.max(point.width, end.width)
        this.mark({
          owner,
          bounds: {
            minX: Math.min(startX, end.x),
            maxX: Math.max(startX, end.x),
            minY: Math.min(startY, end.y),
            maxY: Math.max(startY, end.y),
          },
          layers: [getLayerIndex(point.layer, this.grid.layerCount)],
          distance: (x, y) => {
            const projection = (x - startX) * dx + (y - startY) * dy
            const ratio = squaredLength
              ? Math.max(0, Math.min(1, projection / squaredLength))
              : 0
            return Math.hypot(x - startX - ratio * dx, y - startY - ratio * dy)
          },
          segmentDistance: (a, b) =>
            segmentToSegmentMinDistance(a, b, point, end),
          wireClearance: width / 2 + this.clearance,
          viaClearance:
            (width + this.via.padDiameter) / 2 +
            this.clearance +
            geometryTolerance,
        })
      } else {
        throw new Error(
          "BGA fixed copper must consist of wire and via segments",
        )
      }
    }
  }

  getReusableViaSites(owner: number): Set<ViaSiteId> {
    const sites = new Set<ViaSiteId>()
    for (const [site, viaOwner] of this.existingViaOwners) {
      if (viaOwner === owner && this.canPlaceVia(site, owner)) sites.add(site)
    }
    return sites
  }

  canPlaceVia(site: number, owner: number): boolean {
    const padOwner = this.viaPadOwners[site]
    const reuse =
      this.existingViaOwners.get(site) === owner &&
      this.viaKeepout[site] === owner
    return (
      (this.viaKeepout[site] === 0 || reuse) &&
      (padOwner === 0 || padOwner === owner)
    )
  }
}
