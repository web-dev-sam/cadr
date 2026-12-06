import { expose, transfer } from 'comlink'
import { makeBaseBox, makeCylinder, setOC } from 'replicad'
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

/** The solid with the corner of its box at the origin. */
const buildSolid = ({ primitive, size: [x, y, z] }: ShapeGeometry) =>
  primitive === 'box'
    ? makeBaseBox(x, y, z).translate([x / 2, y / 2, 0])
    : makeCylinder(x / 2, z, [x / 2, y / 2, 0])

const api: KernelApi = {
  load: () => loading,
  buildShapes: shapes => {
    const meshes = Object.fromEntries(
      shapes.map(shape => [shape.id, convertShape(buildSolid(shape))]),
    )
    return transfer(
      meshes,
      Object.values(meshes).flatMap(mesh => [
        mesh.vertices.buffer,
        mesh.normals.buffer,
        mesh.triangles.buffer,
      ]),
    )
  },
}

expose(api)
