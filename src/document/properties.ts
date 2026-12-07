import { fitShape, roundToMicron } from './shapes/fitting'
import { findLinked, shapeKinds } from './shapes/kinds'
import { listWithin, measureBounds } from './tree'
import type { Axis, Doc, Id, Primitive, Role, ShapeLayer, Vec3 } from './types'

const smallestSize = 0.1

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

export const addShape = (
  doc: Doc,
  id: Id,
  primitive: Primitive,
  anchor: Vec3,
) => {
  if (id in doc.nodes) return
  const kind = shapeKinds[primitive]
  const shape: ShapeLayer = {
    id,
    kind: 'shape',
    name: nameNext(doc, kind.name),
    hidden: false,
    primitive,
    size: [...kind.size],
    detail: kind.detail?.first ?? 0,
    anchor,
    rotation: [0, 0, 0],
    edgeRadius: 0,
    role: 'solid',
    formulas: {},
  }
  fitShape(shape)
  doc.nodes[id] = shape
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
  for (const index of findLinked(shape.primitive, axis))
    shape.size[index] = size
  fitShape(shape, axis)
}

/** Sets a cone's top diameter, a prism's sides or a tube's wall; other shapes have none. */
export const setDetail = (doc: Doc, id: Id, value: number) => {
  const shape = findShape(doc, id)
  if (shape === undefined) return
  shape.detail = value
  fitShape(shape)
}

export const setRotation = (doc: Doc, id: Id, axis: Axis, value: number) => {
  const shape = findShape(doc, id)
  if (shape !== undefined) shape.rotation[axis] = roundToMicron(value)
}

export const setEdgeRadius = (doc: Doc, id: Id, radius: number) => {
  const shape = findShape(doc, id)
  if (shape === undefined) return
  shape.edgeRadius = radius
  fitShape(shape)
}

export const setRole = (doc: Doc, ids: Id[], role: Role) => {
  for (const id of ids.flatMap(id => listWithin(doc, id))) {
    const shape = findShape(doc, id)
    if (shape !== undefined) shape.role = role
  }
}
