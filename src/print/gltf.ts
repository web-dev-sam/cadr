import type { NamedMesh } from './threeMf'

const metresPerMillimetre = 0.001
const jsonChunk = 0x4e4f534a
const binaryChunk = 0x004e4942
const floatType = 5126
const unsignedIntType = 5125

type View = { bytes: Uint8Array; target: number }

// glTF is in metres with Y up; the plate is in mm with Z up. Turning about X keeps faces outward.
const convertPoints = (points: Float32Array, scale: number) => {
  const converted = new Float32Array(points.length)
  for (let index = 0; index < points.length; index += 3) {
    converted[index] = (points[index] ?? 0) * scale
    converted[index + 1] = (points[index + 2] ?? 0) * scale
    converted[index + 2] = -(points[index + 1] ?? 0) * scale
  }
  return converted
}

const measureRange = (points: Float32Array) => {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  points.forEach((value, index) => {
    const axis = index % 3
    min[axis] = Math.min(min[axis] ?? value, value)
    max[axis] = Math.max(max[axis] ?? value, value)
  })
  return { min, max }
}

const padBytes = (bytes: Uint8Array, filler: number) => {
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(filler)
  padded.set(bytes)
  return padded
}

/** A binary glTF with one named node per mesh, for Blender and other 3D apps: right size, Z up there too. */
export const writeGlb = (objects: readonly NamedMesh[]): Uint8Array => {
  const filled = objects.filter(({ mesh }) => mesh.triangles.length > 0)
  const views: View[] = []
  const addView = (bytes: Uint8Array, target: number) =>
    views.push({ bytes, target }) - 1
  const meshes = filled.map(({ mesh }) => {
    const positions = convertPoints(mesh.vertices, metresPerMillimetre)
    const normals = convertPoints(mesh.normals, 1)
    const vertexCount = positions.length / 3
    return {
      positions: {
        view: addView(new Uint8Array(positions.buffer), 34962),
        vertexCount,
        ...measureRange(positions),
      },
      normals: addView(new Uint8Array(normals.buffer), 34962),
      indices: addView(
        new Uint8Array(
          mesh.triangles.buffer,
          mesh.triangles.byteOffset,
          mesh.triangles.byteLength,
        ),
        34963,
      ),
      indexCount: mesh.triangles.length,
    }
  })
  let offset = 0
  const bufferViews = views.map(({ bytes, target }) => {
    const view = {
      buffer: 0,
      byteOffset: offset,
      byteLength: bytes.length,
      target,
    }
    offset += bytes.length
    return view
  })
  const accessors = meshes.flatMap(
    ({ positions, normals, indices, indexCount }) => [
      {
        bufferView: positions.view,
        componentType: floatType,
        count: positions.vertexCount,
        type: 'VEC3',
        min: positions.min,
        max: positions.max,
      },
      {
        bufferView: normals,
        componentType: floatType,
        count: positions.vertexCount,
        type: 'VEC3',
      },
      {
        bufferView: indices,
        componentType: unsignedIntType,
        count: indexCount,
        type: 'SCALAR',
      },
    ],
  )
  const json = {
    asset: { version: '2.0', generator: 'cadr' },
    scene: 0,
    scenes: [{ nodes: [...filled.keys()] }],
    nodes: filled.map(({ name }, index) => ({ name, mesh: index })),
    meshes: filled.map(({ name }, index) => ({
      name,
      primitives: [
        {
          attributes: { POSITION: index * 3, NORMAL: index * 3 + 1 },
          indices: index * 3 + 2,
        },
      ],
    })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  }
  const binary = new Uint8Array(offset)
  views.forEach(({ bytes }, index) =>
    binary.set(bytes, bufferViews[index]?.byteOffset ?? 0),
  )
  const jsonBytes = padBytes(
    new TextEncoder().encode(JSON.stringify(json)),
    0x20,
  )
  const binaryBytes = padBytes(binary, 0)
  const total = 12 + 8 + jsonBytes.length + 8 + binaryBytes.length
  const glb = new Uint8Array(total)
  const header = new DataView(glb.buffer)
  header.setUint32(0, 0x46546c67, true)
  header.setUint32(4, 2, true)
  header.setUint32(8, total, true)
  header.setUint32(12, jsonBytes.length, true)
  header.setUint32(16, jsonChunk, true)
  glb.set(jsonBytes, 20)
  header.setUint32(20 + jsonBytes.length, binaryBytes.length, true)
  header.setUint32(24 + jsonBytes.length, binaryChunk, true)
  glb.set(binaryBytes, 28 + jsonBytes.length)
  return glb
}
