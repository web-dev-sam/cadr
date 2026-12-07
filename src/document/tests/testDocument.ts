import type { Doc, Primitive, ShapeLayer, Vec3 } from '../types'

const createShape = (
  id: string,
  name: string,
  primitive: Primitive,
  size: Vec3,
  anchor: Vec3,
): ShapeLayer => {
  const rotation: Vec3 = [0, 0, 0]
  return {
    id,
    kind: 'shape',
    name,
    hidden: false,
    primitive,
    size,
    detail: 0,
    anchor,
    rotation,
    edgeRadius: 0,
    role: 'solid',
    formulas: {},
  }
}

const shapes = [
  createShape('large-box', 'Large box', 'box', [80, 60, 30], [0, 0, 0]),
  createShape('tall-box', 'Tall box', 'box', [30, 30, 70], [90, 20, 0]),
  createShape('small-box', 'Small box', 'box', [40, 25, 12], [-75, -35, 0]),
  createShape('peg', 'Peg', 'cylinder', [2, 2, 2], [-75, -35, 12]),
]

/** Three boxes of different sizes and a 2 mm peg on the smallest: the scene most tests start from. */
export const createTestDocument = (): Doc => ({
  nodes: Object.fromEntries(shapes.map(shape => [shape.id, shape])),
  root: shapes.map(shape => shape.id),
  variables: [],
})
