export type Id = string
export type Vec3 = [number, number, number]
export type Axis = 0 | 1 | 2
export type Primitive =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'ellipsoid'
  | 'dome'
  | 'wedge'
  | 'pyramid'
  | 'cone'
  | 'prism'
  | 'tube'
  | 'torus'
  | 'capsule'
  | 'slot'
  | 'fillet'
export type Role = 'solid' | 'hole' | 'intersect'
export type FormulaField =
  | 'x'
  | 'y'
  | 'z'
  | 'width'
  | 'depth'
  | 'height'
  | 'radius'
  | 'sides'
  | 'topRadius'
  | 'wall'
  | 'turnX'
  | 'turnY'
  | 'turnZ'
  | 'edgeRadius'

export type ShapeLayer = {
  id: Id
  kind: 'shape'
  name: string
  hidden: boolean
  primitive: Primitive
  /** mm and degrees. Size: the box round the unturned shape (a cone's x is its bottom), round x = y = diameter; rotation X, Y, Z in turn about the centre; anchor: the middle of the bottom of the box round the shape as turned. */
  size: Vec3
  /** A cone's top diameter, a prism's or pyramid's number of sides, a tube's wall; 0 for every other shape. */
  detail: number
  anchor: Vec3
  rotation: Vec3
  edgeRadius: number
  role: Role
  /** What was typed into a field, kept while it uses variables; the numbers above hold its result. */
  formulas: Partial<Record<FormulaField, string>>
}

type GroupLayer = {
  id: Id
  kind: 'group'
  name: string
  hidden: boolean
  children: Id[]
}

export type Layer = ShapeLayer | GroupLayer

export type Variable = { name: string; formula: string; value: number }

export type Doc = {
  nodes: Record<Id, Layer>
  root: Id[]
  variables: Variable[]
}
