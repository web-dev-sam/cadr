import { expose, transfer } from 'comlink'
import { makeBaseBox, makeCylinder, makeSphere, setOC } from 'replicad'
import type { Shape3D } from 'replicad'
import initOpenCascade from 'replicad-opencascadejs'
import wasmUrl from 'replicad-opencascadejs/wasm?url'

import type { Axis, Vec3 } from '../document/types'
import type { Cut, KernelApi, MeshBuffers, ShapeGeometry } from './api'

// A hole grows this much every way, so a face flush with a solid's leaves no paper-thin skin.
const overshoot = 0.01
const worldAxes: [Vec3, Vec3, Vec3] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

const loading = initOpenCascade({ locateFile: () => wasmUrl }).then(setOC)

const convertShape = (shape: Shape3D): MeshBuffers => {
  const mesh = shape.mesh({ tolerance: 0.02, angularTolerance: 10 })
  shape.delete()
  return {
    vertices: new Float32Array(mesh.vertices),
    normals: new Float32Array(mesh.normals),
    triangles: new Uint32Array(mesh.triangles),
  }
}

const buildSolid = ({ primitive, size: [x, y, z] }: ShapeGeometry): Shape3D => {
  if (primitive === 'sphere') return makeSphere(x / 2)
  if (primitive === 'cylinder') return makeCylinder(x / 2, z, [0, 0, -z / 2])
  return makeBaseBox(x, y, z).translate([0, 0, -z / 2])
}

// The document caps the radius, but a fillet OpenCascade still refuses leaves the edges sharp
// rather than losing the shape.
const roundEdges = (solid: Shape3D, radius: number): Shape3D => {
  if (radius <= 0) return solid
  try {
    const rounded = solid.fillet(radius)
    solid.delete()
    return rounded
  } catch {
    return solid
  }
}

const buildShape = (geometry: ShapeGeometry) =>
  roundEdges(buildSolid(geometry), geometry.edgeRadius)

const turnShape = (
  shape: Shape3D,
  rotation: Vec3,
  order: Axis[],
  sign: number,
) =>
  order.reduce((turned, axis) => {
    const angle = rotation[axis] * sign
    return angle === 0
      ? turned
      : turned.rotate(angle, [0, 0, 0], worldAxes[axis])
  }, shape)

// Three.js turns about X, then Y, then Z of the shape itself: about the world's Z, Y, X in that order.
const placeHole = ({ hole, holeRotation, solidRotation, offset }: Cut) => {
  const [width, depth, height] = hole.size
  const grown: Vec3 = [
    width + 2 * overshoot,
    depth + 2 * overshoot,
    height + 2 * overshoot,
  ]
  const tool = turnShape(
    buildShape({ ...hole, size: grown }),
    holeRotation,
    [2, 1, 0],
    1,
  )
  return turnShape(tool.translate(offset), solidRotation, [0, 1, 2], -1)
}

const cutHoles = (solid: Shape3D, cuts: Cut[]) =>
  cuts.reduce((shape, cut) => {
    const tool = placeHole(cut)
    try {
      const result = shape.cut(tool)
      shape.delete()
      return result
    } catch {
      return shape
    } finally {
      tool.delete()
    }
  }, solid)

const api: KernelApi = {
  load: () => loading,
  buildShapes: requests => {
    const meshes = requests.map(({ geometry, cuts }) =>
      convertShape(cutHoles(buildShape(geometry), cuts)),
    )
    return transfer(
      meshes,
      meshes.flatMap(mesh => [
        mesh.vertices.buffer,
        mesh.normals.buffer,
        mesh.triangles.buffer,
      ]),
    )
  },
}

expose(api)
