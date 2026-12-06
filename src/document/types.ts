export type Id = string
export type Vec3 = [number, number, number]

export type ShapeLayer = {
  id: Id
  kind: 'shape'
  name: string
  hidden: boolean
  primitive: 'box' | 'cylinder'
  /** Millimetres. A cylinder's x is its diameter, z its height; position is its box corner nearest the origin. */
  size: Vec3
  position: Vec3
}

type GroupLayer = {
  id: Id
  kind: 'group'
  name: string
  hidden: boolean
  children: Id[]
}

export type Layer = ShapeLayer | GroupLayer

export type Doc = {
  nodes: Record<Id, Layer>
  root: Id[]
}
