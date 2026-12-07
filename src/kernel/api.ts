import type { ShapeLayer, Vec3 } from '../document/types'

export type MeshBuffers = {
  vertices: Float32Array
  normals: Float32Array
  triangles: Uint32Array
}

export type SizedMesh = { buffers: MeshBuffers; builtSize: Vec3 }

export type ShapeGeometry = Pick<
  ShapeLayer,
  'primitive' | 'size' | 'detail' | 'edgeRadius'
>

/** A hole or intersect placed for a solid: how it is turned, and its centre from the solid's along the world axes. */
export type Tool = { geometry: ShapeGeometry; rotation: Vec3; offset: Vec3 }

export type MeshRequest = {
  geometry: ShapeGeometry
  rotation: Vec3
  holes: Tool[]
  intersects: Tool[][]
}

export type PrintPart = { request: MeshRequest; rotation: Vec3; centre: Vec3 }

export type KernelApi = {
  load: () => Promise<void>
  buildShapes: (requests: MeshRequest[]) => Promise<MeshBuffers[]>
  buildPrint: (objects: PrintPart[][]) => Promise<MeshBuffers[]>
}
