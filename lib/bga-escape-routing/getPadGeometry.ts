import {
  pointToSegmentDistance,
  segmentToBoundsMinDistance,
} from "@tscircuit/math-utils"
import type { CopperPrimitive } from "./BgaRoutingCopper"
import type { BgaRoutingPad } from "./types"

/** Both grid samples and full segments use the same pad in board-world mm. */
export function getPadGeometry(
  pad: BgaRoutingPad,
): Pick<CopperPrimitive, "bounds" | "distance" | "segmentDistance"> {
  const { center, width, height } = pad
  const halfWidth = width / 2
  const halfHeight = height / 2
  const radians = ((pad.ccwRotationDegrees ?? 0) * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const extentX =
    pad.shape === "circle"
      ? halfWidth
      : Math.abs(cos) * halfWidth + Math.abs(sin) * halfHeight
  const extentY =
    pad.shape === "circle"
      ? halfWidth
      : Math.abs(cos) * halfHeight + Math.abs(sin) * halfWidth
  const bounds = {
    minX: center.x - extentX,
    maxX: center.x + extentX,
    minY: center.y - extentY,
    maxY: center.y + extentY,
  }
  return {
    bounds,
    distance: (x, y) => {
      const dx = x - center.x
      const dy = y - center.y
      if (pad.shape === "circle") return Math.hypot(dx, dy) - halfWidth
      return Math.hypot(
        Math.max(0, Math.abs(cos * dx + sin * dy) - halfWidth),
        Math.max(0, Math.abs(cos * dy - sin * dx) - halfHeight),
      )
    },
    segmentDistance: (a, b) => {
      if (pad.shape === "circle")
        return pointToSegmentDistance(center, a, b) - halfWidth
      if (!radians) return segmentToBoundsMinDistance(a, b, bounds)
      // Rotate the segment into the pad's local axes, centered at the origin.
      const [start, end] = [a, b].map(({ x, y }) => ({
        x: cos * (x - center.x) + sin * (y - center.y),
        y: cos * (y - center.y) - sin * (x - center.x),
      }))
      return segmentToBoundsMinDistance(start!, end!, {
        minX: -halfWidth,
        maxX: halfWidth,
        minY: -halfHeight,
        maxY: halfHeight,
      })
    },
  }
}
