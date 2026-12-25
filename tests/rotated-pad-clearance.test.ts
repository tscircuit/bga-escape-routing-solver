import { expect, test } from "bun:test"
import { getPadGeometry } from "lib/bga-escape-routing/getPadGeometry"

test("grid points and wire segments use the same rotated pad away from the origin", (): void => {
  const pad = getPadGeometry({
    type: "rect",
    center: { x: 3, y: -2 },
    width: 0.8,
    height: 0.2,
    ccwRotationDegrees: 45,
    layers: ["top"],
    connectedTo: [],
  })
  // The diagonal wire is parallel to the long edge and passes 0.3 mm
  // from the pad center. The edge is 0.1 mm from the center.
  const offset = 0.3 / Math.SQRT2
  const x = 3 - offset
  const y = -2 + offset
  expect(pad.distance(x, y)).toBeCloseTo(0.2, 9)
  expect(
    pad.segmentDistance({ x: x - 1, y: y - 1 }, { x: x + 1, y: y + 1 }),
  ).toBeCloseTo(0.2, 9)
  expect(pad.bounds.maxX).toBeCloseTo(3 + 0.5 / Math.SQRT2, 9)
  expect(pad.bounds.minY).toBeCloseTo(-2 - 0.5 / Math.SQRT2, 9)
})
