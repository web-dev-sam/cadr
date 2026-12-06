import type { ShapeLayer, Vec3 } from '../document/types'

export type MeshBuffers = {
  vertices: Float32Array
  normals: Float32Array
  triangles: Uint32Array
}

export type ShapeGeometry = Pick<
  ShapeLayer,
  'primitive' | 'size' | 'edgeRadius'
>

/** A hole cutting a solid: how each is turned, and the hole's centre from the solid's along the world axes. */
export type Cut = {
  hole: ShapeGeometry
  holeRotation: Vec3
  solidRotation: Vec3
  offset: Vec3
}

export type MeshRequest = { geometry: ShapeGeometry; cuts: Cut[] }

export type KernelApi = {
  load: () => Promise<void>
  buildShapes: (requests: MeshRequest[]) => MeshBuffers[]
}
