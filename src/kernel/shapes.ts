import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d'

import {
  findConeCore,
  listPrismCorners,
  listPyramidCorners,
  listWedgeCorners,
} from '../document/shapes/corners'
import type { Primitive, Vec3 } from '../document/types'
import type { ShapeGeometry } from './api'

type Point = [number, number]
/** How many straight segments a circle of `radius` needs. */
type Count = (radius: number) => number
type Build = (geometry: ShapeGeometry, count: Count) => Manifold

const signs = [-1, 1]

/** Builds each shape centred on the box round it, unturned. */
export const createShapeBuilder = ({
  Manifold,
  CrossSection,
}: ManifoldToplevel) => {
  const replaceShapes = (
    used: readonly (Manifold | CrossSection)[],
    result: Manifold,
  ) => {
    for (const shape of used) shape.delete()
    return result
  }

  // Rounding every edge of a convex shape is wrapping a ball round each corner of a copy smaller by the radius.
  const wrapCorners = (corners: Vec3[], radius: number, count: Count) => {
    if (radius <= 0) return Manifold.hull(corners)
    const ball = Manifold.sphere(radius, count(radius))
    const balls = corners.map(corner => ball.translate(corner))
    return replaceShapes([ball, ...balls], Manifold.hull(balls))
  }

  /** Spins round Z an outline in X and Z, its corners rounded by `radius` the same way. */
  const buildRevolved = (
    corners: Point[],
    radius: number,
    segments: number,
    count: Count,
  ) => {
    if (radius <= 0) return Manifold.revolve([corners], segments)
    const circle = CrossSection.circle(radius, count(radius))
    const circles = corners.map(corner => circle.translate(corner))
    const outline = CrossSection.hull(circles)
    return replaceShapes(
      [circle, ...circles, outline],
      Manifold.revolve(outline, segments),
    )
  }

  const listRectangle = (
    [left, right]: Point,
    [bottom, top]: Point,
  ): Point[] => [
    [left, bottom],
    [right, bottom],
    [right, top],
    [left, top],
  ]

  const buildCylinder: Build = (
    { size: [width, , height], edgeRadius },
    count,
  ) => {
    const radius = width / 2
    if (edgeRadius <= 0)
      return Manifold.cylinder(height, radius, radius, count(radius), true)
    const [side, lift] = [radius - edgeRadius, height / 2 - edgeRadius]
    const outline = listRectangle([-side, side], [-lift, lift])
    return buildRevolved(outline, edgeRadius, count(radius), count)
  }

  const buildBall = (radii: Vec3, count: Count) => {
    const ball = Manifold.sphere(1, count(Math.max(...radii)))
    return replaceShapes([ball], ball.scale(radii))
  }

  const builders: Record<Primitive, Build> = {
    box: ({ size: [width, depth, height], edgeRadius }, count) => {
      if (edgeRadius <= 0) return Manifold.cube([width, depth, height], true)
      const reach = (side: number) => side / 2 - edgeRadius
      const corners = signs.flatMap(signX =>
        signs.flatMap(signY =>
          signs.map((signZ): Vec3 => [
            signX * reach(width),
            signY * reach(depth),
            signZ * reach(height),
          ]),
        ),
      )
      return wrapCorners(corners, edgeRadius, count)
    },
    cylinder: buildCylinder,
    sphere: ({ size: [width] }, count) =>
      Manifold.sphere(width / 2, count(width / 2)),
    ellipsoid: ({ size: [width, depth, height] }, count) =>
      buildBall([width / 2, depth / 2, height / 2], count),
    dome: ({ size: [width, , height] }, count) => {
      const ball = buildBall([width / 2, width / 2, height], count)
      const half = ball.trimByPlane([0, 0, 1], 0)
      return replaceShapes([ball, half], half.translate([0, 0, -height / 2]))
    },
    wedge: ({ size, edgeRadius }, count) =>
      wrapCorners(listWedgeCorners(size, edgeRadius), edgeRadius, count),
    pyramid: ({ size, detail, edgeRadius }, count) =>
      wrapCorners(
        listPyramidCorners(size, detail, edgeRadius),
        edgeRadius,
        count,
      ),
    prism: ({ size: [width, , height], detail, edgeRadius }, count) => {
      const lift = height / 2 - edgeRadius
      const corners = listPrismCorners(detail, width, edgeRadius).flatMap(
        ([x, y]): Vec3[] => [
          [x, y, -lift],
          [x, y, lift],
        ],
      )
      return wrapCorners(corners, edgeRadius, count)
    },
    cone: ({ size, detail, edgeRadius }, count) => {
      const [bottom, , height] = size
      const segments = count(Math.max(bottom, detail) / 2)
      if (edgeRadius <= 0)
        return Manifold.cylinder(height, bottom / 2, detail / 2, segments, true)
      const { low, high } = findConeCore(size, detail, edgeRadius)
      const outline: Point[] = [
        [-low[0], low[1]],
        [low[0], low[1]],
        [high[0], high[1]],
        [-high[0], high[1]],
      ]
      return buildRevolved(outline, edgeRadius, segments, count)
    },
    tube: ({ size: [width, , height], detail, edgeRadius }, count) => {
      const [outer, lift] = [width / 2 - edgeRadius, height / 2 - edgeRadius]
      const inner = width / 2 - detail + edgeRadius
      const outline = listRectangle([inner, outer], [-lift, lift])
      return buildRevolved(outline, edgeRadius, count(width / 2), count)
    },
    torus: ({ size: [width, , height] }, count) => {
      const ring = CrossSection.circle(height / 2, count(height / 2))
      const placed = ring.translate([(width - height) / 2, 0])
      return replaceShapes(
        [ring, placed],
        Manifold.revolve(placed, count(width / 2)),
      )
    },
    capsule: ({ size: [width, , height] }, count) => {
      const ball = Manifold.sphere(width / 2, count(width / 2))
      const ends = signs.map(sign =>
        ball.translate([0, 0, sign * (height / 2 - width / 2)]),
      )
      return replaceShapes([ball, ...ends], Manifold.hull(ends))
    },
    slot: ({ size: [width, depth, height], edgeRadius }, count) => {
      const end = Math.min(width, depth) / 2
      const post = buildCylinder(
        {
          primitive: 'cylinder',
          size: [2 * end, 2 * end, height],
          detail: 0,
          edgeRadius,
        },
        count,
      )
      const posts = signs.flatMap(signX =>
        signs.map(signY =>
          post.translate([
            signX * (width / 2 - end),
            signY * (depth / 2 - end),
            0,
          ]),
        ),
      )
      return replaceShapes([post, ...posts], Manifold.hull(posts))
    },
    fillet: ({ size: [width, depth, height] }, count) => {
      const steps = count(Math.max(width, height) / 2) / 4
      const curve = [...Array(steps + 1).keys()].map((step): Point => {
        const angle = ((1 - step / steps) * Math.PI) / 2
        return [
          width / 2 - width * Math.cos(angle),
          height / 2 - height * Math.sin(angle),
        ]
      })
      const outline: Point[] = [[-width / 2, -height / 2], ...curve]
      const strip = Manifold.extrude([outline], depth, 0, 0, [1, 1], true)
      return replaceShapes([strip], strip.rotate([90, 0, 0]))
    },
  }

  return {
    replaceShapes,
    buildShape: (geometry: ShapeGeometry, count: Count) =>
      builders[geometry.primitive](geometry, count),
  }
}
