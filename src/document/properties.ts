import { listWithin, measureBounds } from './tree'
import type { Axis, Doc, Id, Primitive, Role, ShapeLayer, Vec3 } from './types'

const smallestSize = 0.1
const newShapeSize = 20
const primitiveNames: Record<Primitive, string> = {
  box: 'Box',
  cylinder: 'Cylinder',
  sphere: 'Sphere',
}

// Edits add up float error; a micron is far below what a printer resolves.
const roundToMicron = (value: number) => Math.round(value * 1000) / 1000

export const nameNext = (doc: Doc, base: string, first = 1) => {
  const names = new Set(Object.values(doc.nodes).map(layer => layer.name))
  let number = first
  while (names.has(`${base} ${number}`)) number += 1
  return `${base} ${number}`
}

export const nameCopy = (doc: Doc, name: string) => {
  const [, base = name, number = '0'] = /^(.*\S) (\d+)$/.exec(name) ?? []
  return nameNext(doc, base, Number(number) + 1)
}

const findShape = (doc: Doc, id: Id) => {
  const layer = doc.nodes[id]
  return layer?.kind === 'shape' ? layer : undefined
}

// A radius of half the thinnest side leaves no flat face between the rounded edges; a sphere has no edges.
const capEdgeRadius = (shape: ShapeLayer) => {
  const [x, y, z] = shape.size
  const thinnest =
    shape.primitive === 'box' ? Math.min(x, y, z) : Math.min(x, z)
  const cap = shape.primitive === 'sphere' ? 0 : thinnest / 2 - 0.01
  shape.edgeRadius = roundToMicron(Math.max(0, Math.min(shape.edgeRadius, cap)))
}

export const addShape = (
  doc: Doc,
  id: Id,
  primitive: Primitive,
  anchor: Vec3,
) => {
  if (id in doc.nodes) return
  doc.nodes[id] = {
    id,
    kind: 'shape',
    name: nameNext(doc, primitiveNames[primitive]),
    hidden: false,
    primitive,
    size: [newShapeSize, newShapeSize, newShapeSize],
    anchor,
    rotation: [0, 0, 0],
    edgeRadius: 0,
    role: 'solid',
    formulas: {},
  }
  doc.root.unshift(id)
}

export const moveShapes = (doc: Doc, ids: Id[], offset: Vec3) => {
  for (const id of new Set(ids.flatMap(id => listWithin(doc, id)))) {
    const shape = findShape(doc, id)
    if (shape === undefined) continue
    const [x, y, z] = shape.anchor
    shape.anchor = [
      roundToMicron(x + offset[0]),
      roundToMicron(y + offset[1]),
      roundToMicron(z + offset[2]),
    ]
  }
}

/** Puts the bottom centre of everything in `ids` at `value` along `axis`, groups moving as a whole. */
export const setPosition = (doc: Doc, ids: Id[], axis: Axis, value: number) => {
  const bounds = measureBounds(doc, ids)
  if (bounds === undefined) return
  const offset: Vec3 = [0, 0, 0]
  offset[axis] = value - bounds.anchor[axis]
  moveShapes(doc, ids, offset)
}

// The anchor stays put, so a shape grows or turns about the middle of its footprint and stays standing where it stood.
export const setSize = (doc: Doc, id: Id, axis: Axis, value: number) => {
  const shape = findShape(doc, id)
  if (shape === undefined) return
  const size = roundToMicron(Math.max(value, smallestSize))
  const isRound = shape.primitive === 'cylinder' && axis !== 2
  const linked: Axis[] =
    shape.primitive === 'sphere' ? [0, 1, 2] : isRound ? [0, 1] : [axis]
  for (const index of linked) shape.size[index] = size
  capEdgeRadius(shape)
}

export const setRotation = (doc: Doc, id: Id, axis: Axis, value: number) => {
  const shape = findShape(doc, id)
  if (shape !== undefined) shape.rotation[axis] = roundToMicron(value)
}

export const setEdgeRadius = (doc: Doc, id: Id, radius: number) => {
  const shape = findShape(doc, id)
  if (shape === undefined) return
  shape.edgeRadius = radius
  capEdgeRadius(shape)
}

export const setRole = (doc: Doc, ids: Id[], role: Role) => {
  for (const id of ids.flatMap(id => listWithin(doc, id))) {
    const shape = findShape(doc, id)
    if (shape !== undefined) shape.role = role
  }
}
