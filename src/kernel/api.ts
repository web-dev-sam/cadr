import type { Id, ShapeLayer } from '../document/types'

export type MeshBuffers = {
  vertices: Float32Array
  normals: Float32Array
  triangles: Uint32Array
}

export type ShapeGeometry = Pick<ShapeLayer, 'id' | 'primitive' | 'size'>

export type KernelApi = {
  load: () => Promise<void>
  buildShapes: (shapes: ShapeGeometry[]) => Record<Id, MeshBuffers>
}
