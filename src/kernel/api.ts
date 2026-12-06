import type { ShapeLayer } from '../document/types'

export type MeshBuffers = {
  vertices: Float32Array
  normals: Float32Array
  triangles: Uint32Array
}

export type ShapeGeometry = Pick<
  ShapeLayer,
  'primitive' | 'size' | 'edgeRadius'
>

export type KernelApi = {
  load: () => Promise<void>
  buildShapes: (shapes: ShapeGeometry[]) => MeshBuffers[]
}
