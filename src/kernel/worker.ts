import { expose, transfer } from 'comlink'
import { makeBaseBox, setOC } from 'replicad'
import initOpenCascade from 'replicad-opencascadejs'
import wasmUrl from 'replicad-opencascadejs/wasm?url'

import type { KernelApi, MeshBuffers } from './api'

const loading = initOpenCascade({ locateFile: () => wasmUrl }).then(setOC)

const api: KernelApi = {
  load: () => loading,
  buildBox: () => {
    const base = makeBaseBox(60, 40, 20)
    const box = base.fillet(2)
    const mesh = box.mesh({ tolerance: 0.05, angularTolerance: 15 })
    base.delete()
    box.delete()
    const buffers: MeshBuffers = {
      vertices: new Float32Array(mesh.vertices),
      normals: new Float32Array(mesh.normals),
      triangles: new Uint32Array(mesh.triangles),
    }
    return transfer(buffers, [
      buffers.vertices.buffer,
      buffers.normals.buffer,
      buffers.triangles.buffer,
    ])
  },
}

expose(api)
