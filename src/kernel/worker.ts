import { expose, transfer } from 'comlink'
import { makeBaseBox, makeCylinder, setOC } from 'replicad'
import type { Shape3D } from 'replicad'
import initOpenCascade from 'replicad-opencascadejs'
import wasmUrl from 'replicad-opencascadejs/wasm?url'

import type { KernelApi, MeshBuffers } from './api'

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

/** Three boxes of different sizes and a 2 mm peg on the smallest, its own shape so it can be focused. */
const buildTestShapes = (): Shape3D[] => [
  makeBaseBox(80, 60, 30),
  makeBaseBox(30, 30, 70).translate([90, 20, 0]),
  makeBaseBox(40, 25, 12).translate([-75, -35, 0]),
  makeCylinder(1, 2, [-75, -35, 12]),
]

const api: KernelApi = {
  load: () => loading,
  buildTestScene: () => {
    const meshes = buildTestShapes().map(convertShape)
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
