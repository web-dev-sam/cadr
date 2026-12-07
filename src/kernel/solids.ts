import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d'

import { createTurnMatrix } from '../document/tree'
import type { Axis, Vec3 } from '../document/types'
import type {
  MeshBuffers,
  MeshRequest,
  PrintPart,
  ShapeGeometry,
  Tool,
} from './api'

type Matrix = [Vec3, Vec3, Vec3]
type Point = [number, number]
/** How far, in mm, a shape's mesh may stray from its true surface. */
type Tolerance = (geometry: ShapeGeometry) => number

// Holes and intersects grow this much every way, so a face flush with a solid's leaves no paper-thin skin.
const overshoot = 0.01
const leastSegments = 8
// Faces meeting at a sharper angle than this keep a hard edge; anything gentler is drawn as a curve.
const sharpAngle = 50
const printTolerance = 0.01

const mapAxes = <Item>(value: (axis: Axis) => Item): [Item, Item, Item] => [
  value(0),
  value(1),
  value(2),
]

const transposeMatrix = (matrix: Matrix): Matrix =>
  mapAxes(row => mapAxes(column => matrix[column][row]))
const multiplyMatrices = (first: Matrix, second: Matrix): Matrix =>
  mapAxes(row =>
    mapAxes(
      column =>
        first[row][0] * second[0][column] +
        first[row][1] * second[1][column] +
        first[row][2] * second[2][column],
    ),
  )

const applyMatrix = (matrix: Matrix, vector: Vec3): Vec3 =>
  mapAxes(
    row =>
      matrix[row][0] * vector[0] +
      matrix[row][1] * vector[1] +
      matrix[row][2] * vector[2],
  )

const convertToMat4 = (turn: Matrix, shift: Vec3): Mat4 => [
  turn[0][0],
  turn[1][0],
  turn[2][0],
  0,
  turn[0][1],
  turn[1][1],
  turn[2][1],
  0,
  turn[0][2],
  turn[1][2],
  turn[2][2],
  0,
  shift[0],
  shift[1],
  shift[2],
  1,
]

/** Enough straight segments round a circle that none strays more than `tolerance` from it. */
const countSegments = (radius: number, tolerance: number) => {
  const step = Math.acos(Math.max(-1, 1 - tolerance / radius))
  return Math.ceil(Math.max(leastSegments, Math.PI / step) / 4) * 4
}

const createEmptyMesh = (): MeshBuffers => ({
  vertices: new Float32Array(),
  normals: new Float32Array(),
  triangles: new Uint32Array(),
})

const measureScreenTolerance: Tolerance = ({ size }) =>
  Math.max(0.02, Math.max(...size) * 0.001)

/** Builds and meshes shapes with Manifold; every shape is centred on the origin and unturned. */
export const createSolids = ({ Manifold }: ManifoldToplevel) => {
  const replaceShapes = (used: readonly Manifold[], result: Manifold) => {
    for (const shape of used) shape.delete()
    return result
  }

  const joinShapes = (shapes: readonly Manifold[]) => {
    const [only] = shapes
    return shapes.length === 1 && only !== undefined
      ? only
      : replaceShapes(shapes, Manifold.union(shapes))
  }

  // Rounding every edge of a box is the same as wrapping a ball in each of its corners.
  const buildRoundedBox = (size: Vec3, radius: number, segments: number) => {
    const ball = Manifold.sphere(radius, segments)
    const reach = mapAxes(axis => size[axis] / 2 - radius)
    const corners = [-1, 1].flatMap(signX =>
      [-1, 1].flatMap(signY =>
        [-1, 1].map(signZ =>
          ball.translate([
            signX * reach[0],
            signY * reach[1],
            signZ * reach[2],
          ]),
        ),
      ),
    )
    return replaceShapes([ball, ...corners], Manifold.hull(corners))
  }

  const buildRoundedCylinder = (
    radius: number,
    height: number,
    edge: number,
    segments: number,
    edgeSegments: number,
  ) => {
    const steps = edgeSegments / 4
    const listArc = ([middleX, middleY]: Point, from: number) =>
      [...Array(steps + 1).keys()].map((step): Point => {
        const angle = from + (step / steps) * (Math.PI / 2)
        return [
          middleX + edge * Math.cos(angle),
          middleY + edge * Math.sin(angle),
        ]
      })
    const outline: Point[] = [
      [0, -height / 2],
      ...listArc([radius - edge, edge - height / 2], -Math.PI / 2),
      ...listArc([radius - edge, height / 2 - edge], 0),
      [0, height / 2],
    ]
    return Manifold.revolve([outline], segments)
  }

  const buildShape = (geometry: ShapeGeometry, tolerance: number) => {
    const { primitive, size, edgeRadius } = geometry
    const radius = size[0] / 2
    const segments = countSegments(radius, tolerance)
    if (primitive === 'sphere') return Manifold.sphere(radius, segments)
    if (edgeRadius <= 0)
      return primitive === 'cylinder'
        ? Manifold.cylinder(size[2], radius, radius, segments, true)
        : Manifold.cube(size, true)
    const edgeSegments = countSegments(edgeRadius, tolerance)
    return primitive === 'cylinder'
      ? buildRoundedCylinder(
          radius,
          size[2],
          edgeRadius,
          segments,
          edgeSegments,
        )
      : buildRoundedBox(size, edgeRadius, edgeSegments)
  }

  /** A hole or intersect in the frame of the solid it cuts, which `unturn` takes out of its turn. */
  const placeTool = (
    { geometry, rotation, offset }: Tool,
    unturn: Matrix,
    tolerance: Tolerance,
  ) => {
    const size = mapAxes(axis => geometry.size[axis] + 2 * overshoot)
    const shape = buildShape({ ...geometry, size }, tolerance(geometry))
    const turn = multiplyMatrices(unturn, createTurnMatrix(rotation))
    const placed = shape.transform(
      convertToMat4(turn, applyMatrix(unturn, offset)),
    )
    return replaceShapes([shape], placed)
  }

  const buildPart = (
    { geometry, rotation, holes, intersects }: MeshRequest,
    tolerance: Tolerance,
  ) => {
    if (intersects.some(level => level.length === 0)) return undefined
    const unturn = transposeMatrix(createTurnMatrix(rotation))
    const solid = buildShape(geometry, tolerance(geometry))
    const cutters = holes.map(hole => placeTool(hole, unturn, tolerance))
    const cut =
      cutters.length === 0
        ? solid
        : replaceShapes(
            [solid, ...cutters],
            Manifold.difference([solid, ...cutters]),
          )
    return intersects.reduce((part, level) => {
      const region = joinShapes(
        level.map(intersect => placeTool(intersect, unturn, tolerance)),
      )
      return replaceShapes([part, region], part.intersect(region))
    }, cut)
  }

  const convertShape = (shape: Manifold): MeshBuffers => {
    const smooth = shape.calculateNormals(0, sharpAngle)
    const mesh = smooth.getMesh()
    const { vertProperties, triVerts } = mesh
    const stride = mesh.numProp
    replaceShapes([shape, smooth], smooth)
    const count = vertProperties.length / stride
    const vertices = new Float32Array(count * 3)
    const normals = new Float32Array(count * 3)
    for (let index = 0; index < count; index++) {
      const start = index * stride
      vertices.set(vertProperties.subarray(start, start + 3), index * 3)
      normals.set(vertProperties.subarray(start + 3, start + 6), index * 3)
    }
    return { vertices, normals, triangles: new Uint32Array(triVerts) }
  }

  return {
    buildShapes: (requests: readonly MeshRequest[]) =>
      requests.map(request => {
        const part = buildPart(request, measureScreenTolerance)
        return part === undefined ? createEmptyMesh() : convertShape(part)
      }),
    buildPrint: (objects: readonly PrintPart[][]) =>
      objects.map(parts => {
        const placed = parts.flatMap(({ request, rotation, centre }) => {
          const part = buildPart(request, () => printTolerance)
          if (part === undefined) return []
          const turned = part.transform(
            convertToMat4(createTurnMatrix(rotation), centre),
          )
          return [replaceShapes([part], turned)]
        })
        return placed.length === 0
          ? createEmptyMesh()
          : convertShape(joinShapes(placed))
      }),
  }
}
