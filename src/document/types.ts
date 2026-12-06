export type Id = string
export type Vec3 = [number, number, number]
export type Axis = 0 | 1 | 2
export type Primitive = 'box' | 'cylinder' | 'sphere'
export type Role = 'solid' | 'hole' | 'clip'

export type ShapeLayer = {
  id: Id
  kind: 'shape'
  name: string
  hidden: boolean
  primitive: Primitive
  /** mm and degrees. Cylinder x = y = diameter, sphere all three; rotation: X, Y, Z in turn about the centre; anchor: the middle of the bottom of the box around the shape as turned. */
  size: Vec3
  anchor: Vec3
  rotation: Vec3
  edgeRadius: number
  role: Role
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
