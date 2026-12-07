import Module from 'manifold-3d'
import { beforeAll, describe, expect, it } from 'vitest'

import { createTurnMatrix, measureExtents } from '../../document/shapes/extents'
import type { Primitive, Vec3 } from '../../document/types'
import type { MeshBuffers, MeshRequest, ShapeGeometry, Tool } from '../api'
import { createSolids } from '../solids'

let solids: ReturnType<typeof createSolids>

beforeAll(async () => {
  const wasm = await Module()
  wasm.setup()
  solids = createSolids(wasm)
})

const createShape = (
  primitive: Primitive,
  size: Vec3,
  detail = 0,
  edgeRadius = 0,
): ShapeGeometry => ({ primitive, size, detail, edgeRadius })

const createBox = (size: Vec3, edgeRadius = 0) =>
  createShape('box', size, 0, edgeRadius)

const createCylinder = (diameter: number, height: number, edgeRadius = 0) =>
  createShape('cylinder', [diameter, diameter, height], 0, edgeRadius)

const createSolid = (geometry: ShapeGeometry, rotation: Vec3 = [0, 0, 0]) =>
  ({ geometry, rotation, holes: [], intersects: [] }) satisfies MeshRequest

const createTool = (
  geometry: ShapeGeometry,
  offset: Vec3,
  rotation: Vec3 = [0, 0, 0],
): Tool => ({ geometry, rotation, offset })

const readCorner = ({ vertices, triangles }: MeshBuffers, index: number) => {
  const vertex = (triangles[index] ?? 0) * 3
  return [0, 1, 2].map(axis => vertices[vertex + axis] ?? 0)
}

/** The sum of the signed volumes of the cones from the origin to every triangle. */
const measureVolume = (mesh: MeshBuffers) => {
  let volume = 0
  for (let index = 0; index < mesh.triangles.length; index += 3) {
    const [one = 0, two = 0, three = 0] = readCorner(mesh, index)
    const [four = 0, five = 0, six = 0] = readCorner(mesh, index + 1)
    const [seven = 0, eight = 0, nine = 0] = readCorner(mesh, index + 2)
    volume +=
      (one * (five * nine - six * eight) +
        two * (six * seven - four * nine) +
        three * (four * eight - five * seven)) /
      6
  }
  return volume
}

/** Within half a percent: curves are straight segments a few hundredths of a mm inside the surface. */
const checkVolume = (actual: number, expected: number, share = 0.005) =>
  expect(Math.abs(actual / expected - 1)).toBeLessThan(share)

const buildVolume = (request: MeshRequest) => {
  const [mesh] = solids.buildShapes([request])
  return mesh === undefined ? 0 : measureVolume(mesh)
}

describe('solids', () => {
  it('rounds every edge of a box and a cylinder by the edge radius', () => {
    const [inner, radius] = [14, 3]
    const roundedBox =
      inner ** 3 +
      2 * radius * 3 * inner ** 2 +
      Math.PI * radius ** 2 * 3 * inner +
      (4 / 3) * Math.PI * radius ** 3
    checkVolume(
      buildVolume(createSolid(createBox([20, 20, 20], radius))),
      roundedBox,
    )
    const [outer, height, edge] = [10, 30, 2]
    const roundedCylinder =
      Math.PI * outer ** 2 * (height - 2 * edge) +
      2 *
        Math.PI *
        ((outer - edge) ** 2 * edge +
          ((outer - edge) * Math.PI * edge ** 2) / 2 +
          (2 * edge ** 3) / 3)
    checkVolume(
      buildVolume(createSolid(createCylinder(20, height, edge))),
      roundedCylinder,
    )
  })

  it('turns a hole X, then Y, then Z, as the viewport draws it', () => {
    const request: MeshRequest = {
      ...createSolid(createBox([40, 40, 40])),
      holes: [createTool(createBox([10, 10, 30]), [25, 0, 0], [90, 90, 0])],
    }
    checkVolume(buildVolume(request), 40 ** 3 - 10.02 * 10.02 * 10.01)
  })

  it('places a hole along the world axes of a turned solid', () => {
    const request: MeshRequest = {
      ...createSolid(createBox([80, 20, 20]), [0, 0, 90]),
      holes: [createTool(createCylinder(10, 40), [0, 30, 0])],
    }
    const hole = Math.PI * 5 ** 2 * 20
    checkVolume(buildVolume(request), 80 * 20 * 20 - hole)
  })

  it('keeps what is inside any intersect of a level, and nothing when a level misses', () => {
    const intersected: MeshRequest = {
      ...createSolid(createBox([40, 10, 10])),
      intersects: [
        [
          createTool(createBox([10, 20, 20]), [-15, 0, 0]),
          createTool(createBox([10, 20, 20]), [15, 0, 0]),
        ],
      ],
    }
    checkVolume(buildVolume(intersected), 2 * 10 * 10 * 10)
    expect(buildVolume({ ...intersected, intersects: [[]] })).toBe(0)
  })

  it('places each part of a print on the plate and joins them', () => {
    const [mesh] = solids.buildPrint([
      [
        {
          request: createSolid(createBox([10, 10, 10])),
          rotation: [0, 0, 0],
          centre: [0, 0, 5],
        },
        {
          request: createSolid(createBox([10, 10, 10])),
          rotation: [0, 0, 45],
          centre: [5, 0, 5],
        },
      ],
    ])
    const heights = mesh?.vertices.filter((_value, index) => index % 3 === 2)
    expect(Math.min(...(heights ?? []))).toBeCloseTo(0)
    expect(Math.max(...(heights ?? []))).toBeCloseTo(10)
    expect(mesh && measureVolume(mesh)).toBeLessThan(2000)
  })
})

const { PI } = Math
// Each new shape sharp, with its volume, then rounded where it has edges.
const shapes: [ShapeGeometry, number | undefined][] = [
  [createShape('ellipsoid', [20, 14, 10]), (4 / 3) * PI * 10 * 7 * 5],
  [createShape('dome', [20, 20, 8]), (2 / 3) * PI * 100 * 8],
  [createShape('wedge', [20, 14, 10]), ((20 * 10) / 2) * 14],
  [createShape('pyramid', [20, 20, 16], 4), (20 * 20 * 16) / 3],
  [createShape('pyramid', [20, 17.321, 15], 6), 150 * Math.sqrt(3) * 5],
  [createShape('cone', [16, 16, 20], 6), ((PI * 20) / 3) * (64 + 24 + 9)],
  [createShape('cone', [6, 6, 12], 14), ((PI * 12) / 3) * (9 + 21 + 49)],
  [createShape('prism', [20, 17.321, 10], 6), 150 * Math.sqrt(3) * 10],
  [createShape('prism', [20, 19.021, 10], 5), undefined],
  [createShape('tube', [20, 20, 10], 3), PI * 10 * (100 - 49)],
  [createShape('torus', [20, 20, 6]), 2 * PI ** 2 * 7 * 9],
  [createShape('capsule', [10, 10, 24]), PI * 25 * 14 + (4 / 3) * PI * 125],
  [createShape('slot', [24, 10, 8]), (140 + PI * 25) * 8],
  [createShape('fillet', [20, 14, 10]), (200 - (PI * 200) / 4) * 14],
  [createShape('box', [20, 14, 10], 0, 2), undefined],
  [createShape('cylinder', [12, 12, 20], 0, 1), undefined],
  [createShape('wedge', [20, 14, 10], 0, 1.5), undefined],
  [createShape('pyramid', [20, 20, 16], 4, 1), undefined],
  [createShape('pyramid', [20, 19.021, 16], 5, 1), undefined],
  [createShape('cone', [16, 16, 20], 6, 1), undefined],
  [createShape('cone', [16, 16, 20], 0, 1), undefined],
  [createShape('prism', [20, 17.321, 10], 6, 1), undefined],
  [createShape('tube', [20, 20, 10], 3, 1), undefined],
  [createShape('slot', [24, 10, 8], 0, 2), undefined],
]
const turns: Vec3[] = [
  [0, 0, 0],
  [0, 90, 0],
  [30, 45, 60],
  [180, 0, 0],
]

/** The box round the mesh as turned, from its centre. */
const measureTurned = ({ vertices }: MeshBuffers, rotation: Vec3) => {
  const rows = createTurnMatrix(rotation)
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let start = 0; start < vertices.length; start += 3) {
    const vertex = vertices.subarray(start, start + 3)
    rows.forEach(([x, y, z], axis) => {
      const along =
        x * (vertex[0] ?? 0) + y * (vertex[1] ?? 0) + z * (vertex[2] ?? 0)
      low[axis] = Math.min(low[axis] ?? along, along)
      high[axis] = Math.max(high[axis] ?? along, along)
    })
  }
  return { low, high }
}

describe('every shape', () => {
  const cases = shapes.map(([geometry, volume]) => ({
    name: `${geometry.edgeRadius > 0 ? 'rounded ' : ''}${geometry.primitive}`,
    geometry,
    volume,
  }))
  it.each(cases)(
    'builds a $name with the box the document measures, turned any way, and its volume',
    ({ geometry, volume }) => {
      const [mesh] = solids.buildShapes([createSolid(geometry)])
      if (mesh === undefined) throw new Error('no mesh')
      // A small curve, or a hollow one, loses a larger share of itself to those few hundredths.
      if (volume !== undefined) checkVolume(measureVolume(mesh), volume, 0.015)
      for (const rotation of turns) {
        const built = measureTurned(mesh, rotation)
        const exact = measureExtents({ ...geometry, rotation })
        for (const axis of [0, 1, 2] as const) {
          expect(
            Math.abs((built.low[axis] ?? 0) - exact.low[axis]),
          ).toBeLessThan(0.06)
          expect(
            Math.abs((built.high[axis] ?? 0) - exact.high[axis]),
          ).toBeLessThan(0.06)
        }
      }
    },
  )
})
