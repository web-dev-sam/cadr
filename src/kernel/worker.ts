import { expose, transfer } from 'comlink'
import { makeBaseBox, makeCylinder, makeSphere, setOC } from 'replicad'
import type { Shape3D } from 'replicad'
import initOpenCascade from 'replicad-opencascadejs'
import wasmUrl from 'replicad-opencascadejs/wasm?url'

import type { KernelApi, MeshBuffers, ShapeGeometry } from './api'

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

const api: KernelApi = {
  load: () => loading,
  buildShapes: shapes => {
    const meshes = shapes.map(shape =>
      convertShape(roundEdges(buildSolid(shape), shape.edgeRadius)),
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
