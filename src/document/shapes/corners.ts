import type { Vec3 } from '../types'

type Point = [number, number]
/** The inside of a face: every point whose distance along `normal` is at most `offset`. */
type Face = { normal: Vec3; offset: number }

const slack = 1e-9

const multiplyDot = (one: Vec3, other: Vec3) =>
  one[0] * other[0] + one[1] * other[1] + one[2] * other[2]

const multiplyCross = (one: Vec3, other: Vec3): Vec3 => [
  one[1] * other[2] - one[2] * other[1],
  one[2] * other[0] - one[0] * other[2],
  one[0] * other[1] - one[1] * other[0],
]

const createFace = (direction: Vec3, through: Vec3): Face => {
  const length = Math.hypot(...direction)
  const normal: Vec3 = [
    direction[0] / length,
    direction[1] / length,
    direction[2] / length,
  ]
  return { normal, offset: multiplyDot(normal, through) }
}

const findMeeting = (faces: [Face, Face, Face]): Vec3 | undefined => {
  const [first, second, third] = faces
  const across = multiplyCross(second.normal, third.normal)
  const volume = multiplyDot(first.normal, across)
  if (Math.abs(volume) < slack) return undefined
  const parts: [number, Vec3][] = [
    [first.offset, across],
    [second.offset, multiplyCross(third.normal, first.normal)],
    [third.offset, multiplyCross(first.normal, second.normal)],
  ]
  const findCoordinate = (axis: 0 | 1 | 2) =>
    parts.reduce((sum, [scale, along]) => sum + scale * along[axis], 0) / volume
  return [findCoordinate(0), findCoordinate(1), findCoordinate(2)]
}

/** The corners of the solid inside every face, each face first moved `inset` inward. */
const findCorners = (faces: readonly Face[], inset: number): Vec3[] => {
  const moved = faces.map(({ normal, offset }) => ({
    normal,
    offset: offset - inset,
  }))
  return moved.flatMap((first, one) =>
    moved.slice(one + 1).flatMap((second, two) =>
      moved.slice(one + two + 2).flatMap(third => {
        const corner = findMeeting([first, second, third])
        const isInside =
          corner !== undefined &&
          moved.every(
            face => multiplyDot(face.normal, corner) <= face.offset + slack,
          )
        return isInside ? [corner] : []
      }),
    ),
  )
}

/** A ramp: upright at -X, falling to the bottom at +X. */
export const listWedgeCorners = ([width, depth, height]: Vec3, inset: number) =>
  findCorners(
    [
      createFace([0, 0, -1], [0, 0, -height / 2]),
      createFace([-1, 0, 0], [-width / 2, 0, 0]),
      createFace([0, 1, 0], [0, depth / 2, 0]),
      createFace([0, -1, 0], [0, -depth / 2, 0]),
      createFace([height, 0, width], [0, 0, 0]),
    ],
    inset,
  )

export const listPyramidCorners = (
  [width, , height]: Vec3,
  sides: number,
  inset: number,
): Vec3[] => {
  const base = listPrismCorners(sides, width, 0)
  const middleX = base.reduce((sum, [x]) => sum + x, 0) / sides
  const middleY = base.reduce((sum, [, y]) => sum + y, 0) / sides
  const apex: Vec3 = [middleX, middleY, height / 2]
  if (inset <= 0)
    return [...base.map(([x, y]): Vec3 => [x, y, -height / 2]), apex]
  const slopes = base.map(([x, y], index) => {
    const [nextX, nextY] = base[(index + 1) % sides] ?? [x, y]
    const through: Vec3 = [x, y, -height / 2]
    const toApex: Vec3 = [middleX - x, middleY - y, height]
    return createFace(multiplyCross([nextX - x, nextY - y, 0], toApex), through)
  })
  return findCorners(
    [createFace([0, 0, -1], [0, 0, -height / 2]), ...slopes],
    inset,
  )
}

const listPrismAngles = (sides: number) =>
  [...Array(sides).keys()].map(
    index => -Math.PI / 2 + Math.PI / sides + (index * 2 * Math.PI) / sides,
  )

/** A regular polygon of `sides` round a unit circle, a flat side at the front: its box, and that box's middle. */
export const measurePrism = (sides: number) => {
  const angles = listPrismAngles(sides)
  const across = angles.map(Math.cos)
  const deep = angles.map(Math.sin)
  const [left, right] = [Math.min(...across), Math.max(...across)]
  const [front, back] = [Math.min(...deep), Math.max(...deep)]
  return {
    widthShare: right - left,
    depthShare: back - front,
    middle: [(left + right) / 2, (front + back) / 2] satisfies Point,
  }
}

/** The polygon of a prism `width` wide, centred on its box, each side moved `inset` inward. */
export const listPrismCorners = (
  sides: number,
  width: number,
  inset: number,
): Point[] => {
  const { widthShare, middle } = measurePrism(sides)
  const radius = width / widthShare
  const shrunk = radius - inset / Math.cos(Math.PI / sides)
  return listPrismAngles(sides).map(angle => [
    shrunk * Math.cos(angle) - radius * middle[0],
    shrunk * Math.sin(angle) - radius * middle[1],
  ])
}

export const measurePrismApothem = (sides: number, width: number) =>
  (width / measurePrism(sides).widthShare) * Math.cos(Math.PI / sides)

/** A cone grown back by `inset` every way is itself: the radius and height of the bottom and top of that smaller cone. */
export const findConeCore = (
  [bottom, , height]: Vec3,
  top: number,
  inset: number,
) => {
  const slope = (top - bottom) / 2 / height
  const shift = inset * Math.sqrt(1 + slope * slope)
  const reachAt = (z: number) => bottom / 2 + slope * (z + height / 2) - shift
  const apex = slope === 0 ? 0 : (shift - bottom / 2) / slope - height / 2
  const [low, high] = [-height / 2 + inset, height / 2 - inset]
  const lowEnd = reachAt(low) < 0 ? apex : low
  const highEnd = reachAt(high) < 0 ? apex : high
  return {
    low: [Math.max(0, reachAt(lowEnd)), lowEnd] satisfies Point,
    high: [Math.max(0, reachAt(highEnd)), highEnd] satisfies Point,
  }
}

export const measureInradius = (base: number, height: number) =>
  (base * height) / (base + 2 * Math.hypot(base / 2, height))
