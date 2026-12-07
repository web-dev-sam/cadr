import Module from 'manifold-3d'
import { beforeAll, describe, expect, it } from 'vitest'

import type { Vec3 } from '../../document/types'
import type { MeshBuffers, MeshRequest, ShapeGeometry, Tool } from '../api'
import { createSolids } from '../solids'

let solids: ReturnType<typeof createSolids>

beforeAll(async () => {
  const wasm = await Module()
  wasm.setup()
  solids = createSolids(wasm)
})

const createBox = (size: Vec3, edgeRadius = 0): ShapeGeometry => ({
  primitive: 'box',
  size,
  edgeRadius,
})

const createCylinder = (diameter: number, height: number, edgeRadius = 0) =>
  ({
    primitive: 'cylinder',
    size: [diameter, diameter, height],
    edgeRadius,
  }) satisfies ShapeGeometry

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
const checkVolume = (actual: number, expected: number) =>
  expect(Math.abs(actual / expected - 1)).toBeLessThan(0.005)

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
