import {
  getBoundFromCenteredRect,
  getBoundsFromPoints,
  pointToBoundsDistance,
  pointToSegmentDistance,
  segmentToBoundsMinDistance,
} from "@tscircuit/math-utils"
import {
  applyToPoint,
  applyToPoints,
  inverse,
  rotateDEG,
} from "transformation-matrix"
import type { CopperPrimitive } from "./BgaRoutingCopper"
import type { BgaRoutingPad } from "./types"

/** Both grid samples and full segments use the same pad in board-world mm. */
export function getPadGeometry(
  pad: BgaRoutingPad,
): Pick<CopperPrimitive, "bounds" | "distance" | "segmentDistance"> {
  const { center, width, ccwRotationDegrees } = pad
  if (pad.shape === "circle") {
    const radius = width / 2
    return {
      bounds: getBoundFromCenteredRect({ center, width, height: width }),
      distance: (x, y) => Math.hypot(x - center.x, y - center.y) - radius,
      segmentDistance: (a, b) => pointToSegmentDistance(center, a, b) - radius,
    }
  }

  const padBounds = getBoundFromCenteredRect(pad)
  if (!ccwRotationDegrees) {
    return {
      bounds: padBounds,
      distance: (x, y) => pointToBoundsDistance({ x, y }, padBounds),
      segmentDistance: (a, b) => segmentToBoundsMinDistance(a, b, padBounds),
    }
  }

  // Rotate about the pad center so the unrotated bounds stay in board mm.
  const padToBoardTransform = rotateDEG(ccwRotationDegrees, center.x, center.y)
  const boardToPadTransform = inverse(padToBoardTransform)
  const { minX, minY, maxX, maxY } = padBounds
  const corners = applyToPoints(padToBoardTransform, [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ])
  return {
    bounds: getBoundsFromPoints(corners)!,
    distance: (x, y) =>
      pointToBoundsDistance(
        applyToPoint(boardToPadTransform, { x, y }),
        padBounds,
      ),
    segmentDistance: (a, b) =>
      segmentToBoundsMinDistance(
        applyToPoint(boardToPadTransform, a),
        applyToPoint(boardToPadTransform, b),
        padBounds,
      ),
  }
}
