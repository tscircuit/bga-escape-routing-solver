import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import { continuesStraight } from "./continuesStraight"
import { isBgaWireSegmentClear } from "./isBgaWireSegmentClear"
import type { RoutedBranch } from "./shortenTerminalEscapes"
import type { BgaTrace } from "./types"

/** Swap the middle two legs of an alternating straight/diagonal run.
 * A-B-A-B becomes A-A-B-B with the same length and endpoint directions. */
export function simplifyBgaStaircases(
  { pair, trace }: RoutedBranch,
  copper: BgaRoutingCopper,
): void {
  const owner = pair.start.owner
  const route: BgaTrace["route"] = []
  for (const point of trace.route) {
    route.push(point)
    while (route.length >= 5) {
      const a = route.at(-5)!
      const b = route.at(-4)!
      const c = route.at(-3)!
      const d = route.at(-2)!
      const e = route.at(-1)!
      if (
        a.route_type !== "wire" ||
        b.route_type !== "wire" ||
        c.route_type !== "wire" ||
        d.route_type !== "wire" ||
        e.route_type !== "wire"
      )
        break
      // A via interrupts the wire run. The router emits constant-width
      // segments on one layer between consecutive vias.
      if (
        b.layer !== c.layer ||
        c.layer !== d.layer ||
        b.width !== c.width ||
        c.width !== d.width
      )
        break
      // Only combine forward 45-degree turns. Reject right angles and reversals.
      if ((c.x - b.x) * (d.x - c.x) + (c.y - b.y) * (d.y - c.y) <= 0) break
      // Translate the third leg to start at b and the second to finish at d.
      const corner = { ...c, x: b.x + (d.x - c.x), y: b.y + (d.y - c.y) }
      if (
        !continuesStraight([a, b, corner]) ||
        !continuesStraight([corner, d, e])
      )
        break
      if (
        !isBgaWireSegmentClear({ from: b, to: corner, owner }, copper) ||
        !isBgaWireSegmentClear({ from: corner, to: d, owner }, copper)
      )
        break
      route.splice(-4, 3, corner)
    }
  }
  if (route.length === trace.route.length) return
  trace.route = route
  // Later branches must see the new copper as well as the original keepouts.
  copper.markRoute(route, owner)
}
