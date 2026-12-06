export type MeshBuffers = {
  vertices: Float32Array
  normals: Float32Array
  triangles: Uint32Array
}

export type KernelApi = {
  load: () => Promise<void>
  buildTestScene: () => MeshBuffers[]
}
