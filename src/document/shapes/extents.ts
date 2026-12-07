import type { Primitive, ShapeLayer, Vec3 } from '../types'
import {
  findConeCore,
  listPrismCorners,
  listPyramidCorners,
  listWedgeCorners,
} from './corners'

type Outline = Pick<ShapeLayer, 'primitive' | 'size' | 'detail' | 'edgeRadius'>
type Turned = Outline & Pick<ShapeLayer, 'rotation'>
/** How far the shape reaches from its centre along a direction of unit length, in its own frame. */
type Reach = (shape: Outline, direction: Vec3) => number

const reachCorners = (corners: readonly Vec3[], [x, y, z]: Vec3) =>
  Math.max(
    ...corners.map(corner => corner[0] * x + corner[1] * y + corner[2] * z),
  )

const reachRound: Reach = (
  { size: [width, , height], edgeRadius },
  [x, y, z],
) =>
  Math.abs(z) * (height / 2 - edgeRadius) +
  Math.hypot(x, y) * (width / 2 - edgeRadius) +
  edgeRadius

// A rounded shape is a smaller sharp one grown by the edge radius every way, so it reaches that much further.
const reaches: Record<Primitive, Reach> = {
  box: ({ size: [width, depth, height], edgeRadius }, [x, y, z]) =>
    Math.abs(x) * (width / 2 - edgeRadius) +
    Math.abs(y) * (depth / 2 - edgeRadius) +
    Math.abs(z) * (height / 2 - edgeRadius) +
    edgeRadius,
  cylinder: reachRound,
  tube: reachRound,
  sphere: ({ size: [width] }) => width / 2,
  ellipsoid: ({ size: [width, depth, height] }, [x, y, z]) =>
    Math.hypot((x * width) / 2, (y * depth) / 2, (z * height) / 2),
  dome: ({ size: [width, , height] }, [x, y, z]) => {
    const across = (Math.hypot(x, y) * width) / 2
    const lift = (z * height) / 2
    return z > 0 ? Math.hypot(across, z * height) - lift : across - lift
  },
  torus: ({ size: [width, , height] }, [x, y]) =>
    (Math.hypot(x, y) * (width - height)) / 2 + height / 2,
  capsule: ({ size: [width, , height] }, [, , z]) =>
    Math.abs(z) * (height / 2 - width / 2) + width / 2,
  slot: ({ size: [width, depth, height], edgeRadius }, [x, y, z]) => {
    const end = Math.min(width, depth) / 2
    return (
      Math.abs(x) * (width / 2 - end) +
      Math.abs(y) * (depth / 2 - end) +
      Math.hypot(x, y) * (end - edgeRadius) +
      Math.abs(z) * (height / 2 - edgeRadius) +
      edgeRadius
    )
  },
  cone: ({ size, detail, edgeRadius }, [x, y, z]) => {
    const { low, high } = findConeCore(size, detail, edgeRadius)
    const across = Math.hypot(x, y)
    return (
      Math.max(z * low[1] + across * low[0], z * high[1] + across * high[0]) +
      edgeRadius
    )
  },
  prism: ({ size: [width, , height], detail, edgeRadius }, direction) => {
    const lift = height / 2 - edgeRadius
    const corners = listPrismCorners(detail, width, edgeRadius).flatMap(
      ([x, y]): Vec3[] => [
        [x, y, lift],
        [x, y, -lift],
      ],
    )
    return reachCorners(corners, direction) + edgeRadius
  },
  wedge: ({ size, edgeRadius }, direction) =>
    reachCorners(listWedgeCorners(size, edgeRadius), direction) + edgeRadius,
  pyramid: ({ size, detail, edgeRadius }, direction) =>
    reachCorners(listPyramidCorners(size, detail, edgeRadius), direction) +
    edgeRadius,
  fillet: ({ size }, direction) =>
    reachCorners(listWedgeCorners(size, 0), direction),
}

/** Rows are world X, Y, Z; columns the shape's own axes. Turns X, then Y, then Z, as three.js does. */
export const createTurnMatrix = ([turnX, turnY, turnZ]: Vec3): [
  Vec3,
  Vec3,
  Vec3,
] => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180
  const [cosX, sinX] = [Math.cos(toRadians(turnX)), Math.sin(toRadians(turnX))]
  const [cosY, sinY] = [Math.cos(toRadians(turnY)), Math.sin(toRadians(turnY))]
  const [cosZ, sinZ] = [Math.cos(toRadians(turnZ)), Math.sin(toRadians(turnZ))]
  return [
    [cosY * cosZ, -cosY * sinZ, sinY],
    [
      cosX * sinZ + sinX * cosZ * sinY,
      cosX * cosZ - sinX * sinZ * sinY,
      -sinX * cosY,
    ],
    [
      sinX * sinZ - cosX * cosZ * sinY,
      sinX * cosZ + cosX * sinZ * sinY,
      cosX * cosY,
    ],
  ]
}

/** The exact box round the turned shape, from its centre: the centre of the box round it unturned. */
export const measureExtents = (shape: Turned) => {
  const reach = reaches[shape.primitive]
  const [rowX, rowY, rowZ] = createTurnMatrix(shape.rotation)
  const reachAlong = (sign: number, [x, y, z]: Vec3) =>
    sign * reach(shape, [sign * x, sign * y, sign * z])
  const measureSide = (sign: number): Vec3 => [
    reachAlong(sign, rowX),
    reachAlong(sign, rowY),
    reachAlong(sign, rowZ),
  ]
  return { low: measureSide(-1), high: measureSide(1) }
}

/** Where the shape's centre is, the anchor being the middle of the bottom of the box round it as turned. */
export const findCentre = (
  shape: Turned & Pick<ShapeLayer, 'anchor'>,
): Vec3 => {
  const { low, high } = measureExtents(shape)
  const [x, y, z] = shape.anchor
  return [x - (low[0] + high[0]) / 2, y - (low[1] + high[1]) / 2, z - low[2]]
}
