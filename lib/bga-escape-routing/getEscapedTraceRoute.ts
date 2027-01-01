import type { BgaConnectionName, BgaTrace, BgaWire } from "./types"
import { continuesStraight } from "./continuesStraight"
import { getLayerName } from "./routingLayers"
import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import type { RoutingTerminal, TerminalEscape } from "./findTerminalEscape"

export type EscapedTerminal = RoutingTerminal & {
  path: number[]
  viaSite?: number
}
export type TerminalPair = {
  start: EscapedTerminal
  end: EscapedTerminal
  connectionName: BgaConnectionName
}

type Route = BgaTrace["route"]
type RouteContext = { width: number; copper: BgaRoutingCopper }

function getWireAndViaRoute(
  cells: number[],
  { width, copper }: RouteContext,
): Route {
  const { grid } = copper
  const vertices = cells.filter(
    (cell, index) => !index || cell !== cells[index - 1],
  )
  const corners = vertices.filter((cell, index) => {
    if (!index || index === vertices.length - 1) return true
    return cell - vertices[index - 1]! !== vertices[index + 1]! - cell
  })
  const route: Route = []
  for (const [index, cell] of corners.entries()) {
    const layer = getLayerName(
      Math.floor(cell / grid.layerSize),
      grid.layerCount,
    )
    const point = grid.getPoint(cell)
    const previous = corners[index - 1]
    if (previous !== undefined) {
      const previousLayer = getLayerName(
        Math.floor(previous / grid.layerSize),
        grid.layerCount,
      )
      if (previousLayer !== layer) {
        route.push({
          route_type: "via",
          ...point,
          from_layer: previousLayer,
          to_layer: layer,
          via_diameter: copper.via.padDiameter,
          via_hole_diameter: copper.via.holeDiameter,
        })
      }
    }
    route.push({ route_type: "wire", ...point, layer, width })
  }
  return route
}

export function getReservedEscapeRoute(
  terminal: RoutingTerminal & TerminalEscape,
  copper: BgaRoutingCopper,
): Route {
  const { point, path, width, viaSite } = terminal
  const { innerSignalLayers } = copper.grid
  const targetLayer =
    point.layer === "top" ? innerSignalLayers[0]! : innerSignalLayers.at(-1)!
  const viaCell = targetLayer * copper.grid.layerSize + viaSite
  const route = getWireAndViaRoute([...path, viaCell], { width, copper })
  route.unshift({
    route_type: "wire",
    x: point.x,
    y: point.y,
    width,
    layer: point.layer,
  })
  return route
}

function needsGridEntryVertex({
  terminalWire,
  gridWire,
  adjacentPoint,
  hasReservedVia,
  isStart,
}: {
  terminalWire: BgaWire
  gridWire: BgaWire
  adjacentPoint: Route[number] | undefined
  hasReservedVia: boolean
  isStart: boolean
}): boolean {
  if (
    Math.hypot(gridWire.x - terminalWire.x, gridWire.y - terminalWire.y) <= 1e-9
  ) {
    return false
  }
  if (hasReservedVia || adjacentPoint?.route_type !== "wire") {
    return true
  }
  const triple: [BgaWire, BgaWire, BgaWire] = isStart
    ? [terminalWire, gridWire, adjacentPoint]
    : [adjacentPoint, gridWire, terminalWire]
  return !continuesStraight(triple)
}

export function getEscapedTraceRoute(
  branch: TerminalPair & { path: number[] },
  copper: BgaRoutingCopper,
): Route {
  const { start, end, path } = branch
  const { layerSize } = copper.grid
  // Connect each surface approach directly to the trunk's actual layer.
  // Starting the search on an inner layer must not introduce a second drill.
  const firstSite = path[0]! % layerSize
  const lastSite = path[path.length - 1]! % layerSize
  const skipStart = path.length > 1 && firstSite === path[1]! % layerSize
  const skipEnd =
    path.length > 1 && lastSite === path[path.length - 2]! % layerSize
  const trunk = path.slice(skipStart ? 1 : 0, skipEnd ? -1 : undefined)
  const cells = [...start.path, ...trunk, ...end.path.toReversed()]
  const route = getWireAndViaRoute(cells, { width: start.width, copper })
  const first = route[0]
  const last = route[route.length - 1]
  if (first?.route_type !== "wire" || last?.route_type !== "wire") {
    throw new Error("BGA track must begin and end on terminal copper")
  }

  const startWire = {
    route_type: "wire" as const,
    x: start.point.x,
    y: start.point.y,
    width: start.width,
    layer: start.point.layer,
    start_pcb_port_id: start.point.pcb_port_id,
  }
  const endWire = {
    route_type: "wire" as const,
    x: end.point.x,
    y: end.point.y,
    width: end.width,
    layer: end.point.layer,
    end_pcb_port_id: end.point.pcb_port_id,
  }
  if (first === last) return [startWire, endWire]
  // Preserve the snapped grid vertex whenever attaching an off-grid terminal
  // would bend a grid-aligned run or skip a reserved drill/escape.
  if (
    needsGridEntryVertex({
      terminalWire: startWire,
      gridWire: first,
      adjacentPoint: route[1],
      hasReservedVia: start.viaSite !== undefined,
      isStart: true,
    })
  )
    route.unshift(startWire)
  else Object.assign(first, startWire)
  if (
    needsGridEntryVertex({
      terminalWire: endWire,
      gridWire: last,
      adjacentPoint: route.at(-2),
      hasReservedVia: end.viaSite !== undefined,
      isStart: false,
    })
  )
    route.push(endWire)
  else Object.assign(last, endWire)
  return route
}
