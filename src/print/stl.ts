import type { MeshBuffers } from '../kernel/api'

const headerBytes = 80
const triangleBytes = 50

type Point = [number, number, number]

const readPoint = ({ vertices }: MeshBuffers, index: number): Point => [
  vertices[index * 3] ?? 0,
  vertices[index * 3 + 1] ?? 0,
  vertices[index * 3 + 2] ?? 0,
]

const subtractPoints = (to: Point, from: Point): Point => [
  to[0] - from[0],
  to[1] - from[1],
  to[2] - from[2],
]

const measureNormal = (first: Point, second: Point, third: Point): Point => {
  const along = subtractPoints(second, first)
  const across = subtractPoints(third, first)
  const normal: Point = [
    along[1] * across[2] - along[2] * across[1],
    along[2] * across[0] - along[0] * across[2],
    along[0] * across[1] - along[1] * across[0],
  ]
  const length = Math.hypot(...normal) || 1
  return [normal[0] / length, normal[1] / length, normal[2] / length]
}

/** A binary STL of every mesh together, in mm, as placed on the plate. */
export const writeStl = (meshes: readonly MeshBuffers[]): Uint8Array => {
  const count = meshes.reduce((sum, mesh) => sum + mesh.triangles.length / 3, 0)
  const bytes = new Uint8Array(headerBytes + 4 + triangleBytes * count)
  bytes.set(new TextEncoder().encode('cadr'))
  const view = new DataView(bytes.buffer)
  view.setUint32(headerBytes, count, true)
  let offset = headerBytes + 4
  for (const mesh of meshes) {
    for (let corner = 0; corner < mesh.triangles.length; corner += 3) {
      const points = [0, 1, 2].map(step =>
        readPoint(mesh, mesh.triangles[corner + step] ?? 0),
      )
      const [first = [0, 0, 0], second = first, third = first] = points
      for (const value of [
        ...measureNormal(first, second, third),
        ...first,
        ...second,
        ...third,
      ]) {
        view.setFloat32(offset, value, true)
        offset += 4
      }
      offset += 2
    }
  }
  return bytes
}
