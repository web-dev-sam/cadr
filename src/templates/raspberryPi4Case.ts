import type { Doc, Id, Layer, Primitive, Role, Vec3 } from '../document/types'

/** A layer followed by everything inside it. */
type Subtree = Layer[]

// From the Raspberry Pi 4 mechanical drawing: an 85 × 56 mm board, centred on the plate, with M2.5
// holes 3.5 mm in from the end away from the network and USB ports, 58 and 49 mm apart.
const floor = 2
const wall = 2
const clearance = 1
const standoffHeight = 3
const boardThickness = 1.5
const wallAboveBoard = 5
const board: Vec3 = [85, 56, boardThickness]
const boardTop = floor + standoffHeight + boardThickness
const outer: Vec3 = [
  board[0] + 2 * (clearance + wall),
  board[1] + 2 * (clearance + wall),
  boardTop + wallAboveBoard,
]
const holeXs = [-board[0] / 2 + 3.5, -board[0] / 2 + 61.5]
const holeYs = [-board[1] / 2 + 3.5, board[1] / 2 - 3.5]
const frontWallY = -outer[1] / 2 + wall / 2
const sideWallX = outer[0] / 2 - wall / 2
const notchDepth = 6
const notchHeight = outer[2] - boardTop

// Ports along the long side, centred this far from the board's left end, then along the right end.
const frontPorts: [string, number, number][] = [
  ['USB-C power', 11.2, 10],
  ['Micro HDMI 0', 26, 8],
  ['Micro HDMI 1', 39.5, 8],
  ['Audio', 54, 7],
]
const sidePorts: [string, number, number][] = [
  ['USB 2.0', 9, 15],
  ['USB 3.0', 27, 15],
  ['Ethernet', 45.75, 17],
]

const createShape = (
  id: Id,
  name: string,
  primitive: Primitive,
  size: Vec3,
  anchor: Vec3,
  role: Role = 'solid',
): Subtree => [
  {
    id,
    kind: 'shape',
    name,
    hidden: false,
    primitive,
    size,
    anchor,
    rotation: [0, 0, 0],
    edgeRadius: 0,
    role,
  },
]

const createGroup = (id: Id, name: string, children: Subtree[]): Subtree => [
  {
    id,
    kind: 'group',
    name,
    hidden: false,
    children: children.flatMap(([child]) =>
      child === undefined ? [] : [child.id],
    ),
  },
  ...children.flat(),
]

const ports = [
  ...frontPorts.map(([name, along, width], index) =>
    createShape(
      `front-port-${index}`,
      name,
      'box',
      [width, notchDepth, notchHeight],
      [-board[0] / 2 + along, frontWallY, boardTop],
      'hole',
    ),
  ),
  ...sidePorts.map(([name, along, width], index) =>
    createShape(
      `side-port-${index}`,
      name,
      'box',
      [notchDepth, width, notchHeight],
      [sideWallX, -board[1] / 2 + along, boardTop],
      'hole',
    ),
  ),
  createShape(
    'micro-sd',
    'microSD card',
    'box',
    [notchDepth, 13, boardTop - floor],
    [-sideWallX, 0, floor],
    'hole',
  ),
]

const corners = holeXs.flatMap(x => holeYs.map((y): Vec3 => [x, y, floor]))

const walls = createShape('walls', 'Walls', 'box', outer, [0, 0, 0]).map(
  layer => (layer.kind === 'shape' ? { ...layer, edgeRadius: 1 } : layer),
)

const layers = createGroup('case', 'Raspberry Pi 4 case', [
  createGroup('shell', 'Shell', [
    walls,
    createShape(
      'inside',
      'Inside',
      'box',
      [outer[0] - 2 * wall, outer[1] - 2 * wall, outer[2] - floor],
      [0, 0, floor],
      'hole',
    ),
    createGroup('ports', 'Ports', ports),
  ]),
  createGroup(
    'standoffs',
    'Standoffs',
    corners.map((corner, index) =>
      createShape(
        `standoff-${index}`,
        `Standoff ${index + 1}`,
        'cylinder',
        [6, 6, standoffHeight],
        corner,
      ),
    ),
  ),
  // 2.2 mm takes an M2.5 screw cut into the plastic; widen to about 3.6 mm for heat-set inserts.
  createGroup(
    'screw-holes',
    'Screw holes',
    corners.map(([x, y], index) =>
      createShape(
        `screw-${index}`,
        `Screw hole ${index + 1}`,
        'cylinder',
        [2.2, 2.2, standoffHeight + 1],
        [x, y, floor - 1],
        'hole',
      ),
    ),
  ),
])

/** The bottom of a case for a Raspberry Pi 4, built from boxes, cylinders and holes. */
export const createRaspberryPi4Case = (): Doc => ({
  nodes: Object.fromEntries(layers.map(layer => [layer.id, layer])),
  root: ['case'],
})
