import {
  applyShapeFormulas,
  readValues,
} from '../document/formulas/shapeFormulas'
import { setEdgeRadius } from '../document/properties'
import type {
  Doc,
  Id,
  Layer,
  Primitive,
  Role,
  ShapeLayer,
  Variable,
  Vec3,
} from '../document/types'

/** A layer followed by everything inside it. */
type Subtree = Layer[]

// From the Raspberry Pi 4 mechanical drawing: an 85 × 56 mm board, centred on the plate, with M2.5
// holes 3.5 mm in from the end away from the network and USB ports, 58 and 49 mm apart.
const variables: Variable[] = [
  { name: 'wall', formula: '2', value: 2 },
  { name: 'clearance', formula: '1', value: 1 },
  { name: 'board_width', formula: '85', value: 85 },
  { name: 'board_depth', formula: '56', value: 56 },
  { name: 'screw', formula: '2.7', value: 2.7 },
  { name: 'nut', formula: '5.4', value: 5.4 },
]
const floor = 2
const standoffHeight = 3
const boardTop = floor + standoffHeight + 1.5
const outerHeight = boardTop + 5
const notchHeight = outerHeight - boardTop
const notchDepth = '$wall + 4'
const leftEnd = '-$board_width/2'
const frontEnd = '-$board_depth/2'
const frontWall = `${frontEnd} - $clearance - $wall/2`
const sideWall = '$board_width/2 + $clearance + $wall/2'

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
const holeXs = [`${leftEnd} + 3.5`, `${leftEnd} + 61.5`]
const holeYs = [`${frontEnd} + 3.5`, '$board_depth/2 - 3.5']
const corners = holeXs.flatMap(x => holeYs.map(y => ({ x, y })))

const createShape = (
  id: Id,
  name: string,
  primitive: Primitive,
  size: Vec3,
  bottom: number,
  formulas: ShapeLayer['formulas'],
  role: Role = 'solid',
  detail = 0,
): Subtree => [
  {
    id,
    kind: 'shape',
    name,
    hidden: false,
    primitive,
    size,
    detail,
    anchor: [0, 0, bottom],
    rotation: [0, 0, 0],
    edgeRadius: 0,
    role,
    formulas,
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

const createPorts = () => [
  ...frontPorts.map(([name, along, width], index) =>
    createShape(
      `front-port-${index}`,
      name,
      'box',
      [width, 1, notchHeight],
      boardTop,
      { depth: notchDepth, x: `${leftEnd} + ${along}`, y: frontWall },
      'hole',
    ),
  ),
  ...sidePorts.map(([name, along, width], index) =>
    createShape(
      `side-port-${index}`,
      name,
      'box',
      [1, width, notchHeight],
      boardTop,
      { width: notchDepth, x: sideWall, y: `${frontEnd} + ${along}` },
      'hole',
    ),
  ),
  createShape(
    'micro-sd',
    'microSD card',
    'box',
    [1, 13, boardTop - floor],
    floor,
    { width: notchDepth, x: `-(${sideWall})` },
    'hole',
  ),
]

const createLayers = () =>
  createGroup('case', 'Raspberry Pi 4 case', [
    createGroup('shell', 'Shell', [
      createShape('walls', 'Walls', 'box', [1, 1, outerHeight], 0, {
        width: '$board_width + 2*($clearance + $wall)',
        depth: '$board_depth + 2*($clearance + $wall)',
      }),
      createShape(
        'inside',
        'Inside',
        'box',
        [1, 1, outerHeight - floor],
        floor,
        {
          width: '$board_width + 2*$clearance',
          depth: '$board_depth + 2*$clearance',
        },
        'hole',
      ),
      createGroup('ports', 'Ports', createPorts()),
    ]),
    createGroup(
      'standoffs',
      'Standoffs',
      corners.map((corner, index) =>
        createShape(
          `standoff-${index}`,
          `Standoff ${index + 1}`,
          'tube',
          [6, 6, standoffHeight],
          floor,
          { ...corner, wall: '3 - $screw/2' },
          'solid',
          1.65,
        ),
      ),
    ),
    // M2.5 × 6 mm screws go down through the board and standoffs into nuts pressed in from below.
    createGroup(
      'screw-holes',
      'Screw holes',
      corners.map((corner, index) =>
        createShape(
          `screw-${index}`,
          `Screw hole ${index + 1}`,
          'cylinder',
          [2.7, 2.7, floor + 2],
          -1,
          { ...corner, radius: '$screw/2' },
          'hole',
        ),
      ),
    ),
    createGroup(
      'nut-traps',
      'Nut traps',
      corners.map((corner, index) =>
        createShape(
          `nut-${index}`,
          `Nut trap ${index + 1}`,
          'prism',
          [6.235, 5.4, floor + 1.5],
          -1,
          { ...corner, depth: '$nut' },
          'hole',
          6,
        ),
      ),
    ),
  ])

/** The bottom of a case for a Raspberry Pi 4 on four variables; the walls are rounded once they have their size. */
export const createRaspberryPi4Case = (): Doc => {
  const doc: Doc = {
    nodes: Object.fromEntries(createLayers().map(layer => [layer.id, layer])),
    root: ['case'],
    variables: structuredClone(variables),
  }
  applyShapeFormulas(doc, readValues(doc))
  setEdgeRadius(doc, 'walls', 1)
  return doc
}
