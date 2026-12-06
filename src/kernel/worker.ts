import { expose, transfer } from 'comlink'
import Module from 'manifold-3d'
import wasmUrl from 'manifold-3d/manifold.wasm?url'

import type { KernelApi, MeshBuffers } from './api'
import { createSolids } from './solids'

const loading = Module({ locateFile: () => wasmUrl }).then(wasm => {
  wasm.setup()
  return createSolids(wasm)
})

const sendMeshes = (meshes: MeshBuffers[]) =>
  transfer(
    meshes,
    meshes.flatMap(mesh => [
      mesh.vertices.buffer,
      mesh.normals.buffer,
      mesh.triangles.buffer,
    ]),
  )

const api: KernelApi = {
  load: async () => {
    await loading
  },
  buildShapes: async requests =>
    sendMeshes((await loading).buildShapes(requests)),
  buildPrint: async objects => sendMeshes((await loading).buildPrint(objects)),
}

expose(api)
