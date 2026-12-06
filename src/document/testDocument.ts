import type { Doc, ShapeLayer } from './types'

const shapes: ShapeLayer[] = [
  {
    id: 'large-box',
    kind: 'shape',
    name: 'Large box',
    hidden: false,
    primitive: 'box',
    size: [80, 60, 30],
    position: [-40, -30, 0],
  },
  {
    id: 'tall-box',
    kind: 'shape',
    name: 'Tall box',
    hidden: false,
    primitive: 'box',
    size: [30, 30, 70],
    position: [75, 5, 0],
  },
  {
    id: 'small-box',
    kind: 'shape',
    name: 'Small box',
    hidden: false,
    primitive: 'box',
    size: [40, 25, 12],
    position: [-95, -47.5, 0],
  },
  {
    id: 'peg',
    kind: 'shape',
    name: 'Peg',
    hidden: false,
    primitive: 'cylinder',
    size: [2, 2, 2],
    position: [-76, -36, 12],
  },
]

/** Three boxes of different sizes and a 2 mm peg on the smallest: the first document. */
export const createTestDocument = (): Doc => ({
  nodes: Object.fromEntries(shapes.map(shape => [shape.id, shape])),
  root: shapes.map(shape => shape.id),
})
