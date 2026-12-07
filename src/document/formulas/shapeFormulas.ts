import type { Command } from '../commands'
import {
  setDetail,
  setEdgeRadius,
  setPosition,
  setRotation,
  setSize,
} from '../properties'
import { findLinked, shapeKinds } from '../shapes/kinds'
import { listWithin } from '../tree'
import type {
  Axis,
  Doc,
  FormulaField,
  Id,
  Primitive,
  ShapeLayer,
} from '../types'
import { evaluateExpression, isFormula } from './expression'

type Setter = (doc: Doc, id: Id, value: number) => void

const axes: Axis[] = [0, 1, 2]
const positionFields: Record<Axis, FormulaField> = { 0: 'x', 1: 'y', 2: 'z' }
const turnFields: Record<Axis, FormulaField> = {
  0: 'turnX',
  1: 'turnY',
  2: 'turnZ',
}

const fieldSetters: Record<FormulaField, Setter> = {
  x: (doc, id, value) => setPosition(doc, [id], 0, value),
  y: (doc, id, value) => setPosition(doc, [id], 1, value),
  z: (doc, id, value) => setPosition(doc, [id], 2, value),
  width: (doc, id, value) => setSize(doc, id, 0, value),
  depth: (doc, id, value) => setSize(doc, id, 1, value),
  height: (doc, id, value) => setSize(doc, id, 2, value),
  radius: (doc, id, value) => setSize(doc, id, 0, value * 2),
  sides: setDetail,
  topRadius: (doc, id, value) => setDetail(doc, id, value * 2),
  wall: setDetail,
  turnX: (doc, id, value) => setRotation(doc, id, 0, value),
  turnY: (doc, id, value) => setRotation(doc, id, 1, value),
  turnZ: (doc, id, value) => setRotation(doc, id, 2, value),
  edgeRadius: setEdgeRadius,
}

const fieldNames: Record<FormulaField, string> = {
  x: 'Position X',
  y: 'Position Y',
  z: 'Position Z',
  width: 'Width',
  depth: 'Depth',
  height: 'Height',
  radius: 'Radius',
  sides: 'Sides',
  topRadius: 'Top radius',
  wall: 'Wall',
  turnX: 'Rotation X',
  turnY: 'Rotation Y',
  turnZ: 'Rotation Z',
  edgeRadius: 'Edge radius',
}

// Sides come first, since they set a prism's depth from its width; sizes, turn and edge radius come
// before position, so a position formula holds for the final size (D14).
export const formulaFields: FormulaField[] = [
  'sides',
  'width',
  'depth',
  'height',
  'radius',
  'topRadius',
  'wall',
  'turnX',
  'turnY',
  'turnZ',
  'edgeRadius',
  'x',
  'y',
  'z',
]

/** The size fields set together with `axis`: both a prism's width and depth, for one. */
const listLinkedFields = (primitive: Primitive, axis: Axis) => {
  const linked = findLinked(primitive, axis)
  return shapeKinds[primitive].sizes
    .filter(size => linked.includes(size.axis))
    .map(size => size.field)
}

const listShapes = (doc: Doc, ids: readonly Id[]) =>
  [...new Set(ids.flatMap(id => listWithin(doc, id)))].flatMap(id => {
    const layer = doc.nodes[id]
    return layer?.kind === 'shape' ? [layer] : []
  })

export const readValues = (doc: Doc) =>
  new Map(doc.variables.map(({ name, value }) => [name, value]))

/** Sets a shape field to what `text` comes to, keeping `text` if it is a formula; text that fails changes nothing. */
export const setFormula = (
  doc: Doc,
  id: Id,
  field: FormulaField,
  text: string,
) => {
  const shape = doc.nodes[id]
  const outcome = evaluateExpression(text, { values: readValues(doc) })
  if (shape?.kind !== 'shape' || !outcome.ok) return
  fieldSetters[field](doc, id, outcome.value)
  const sizeField = shapeKinds[shape.primitive].sizes.find(
    size => size.field === field,
  )
  for (const linked of sizeField === undefined
    ? []
    : listLinkedFields(shape.primitive, sizeField.axis))
    delete shape.formulas[linked]
  if (isFormula(text)) shape.formulas[field] = text.trim()
  else delete shape.formulas[field]
}

/** Works out the formulas of the shapes in `ids` with `values`; one that fails becomes the number it last was. */
export const applyShapeFormulas = (
  doc: Doc,
  values: ReadonlyMap<string, number>,
  ids: readonly Id[] = doc.root,
) => {
  const shapes = listShapes(doc, ids)
  for (const field of formulaFields) {
    for (const shape of shapes) {
      const text = shape.formulas[field]
      if (text === undefined) continue
      const outcome = evaluateExpression(text, { values })
      if (outcome.ok) fieldSetters[field](doc, shape.id, outcome.value)
      else delete shape.formulas[field]
    }
  }
}

/** Why some shape formula fails with `values`, if one does. */
export const checkShapeFormulas = (
  doc: Doc,
  values: ReadonlyMap<string, number>,
) => {
  for (const shape of listShapes(doc, doc.root)) {
    for (const field of formulaFields) {
      const text = shape.formulas[field]
      const outcome =
        text === undefined ? undefined : evaluateExpression(text, { values })
      if (outcome?.ok === false)
        return `${shape.name} ${fieldNames[field]}: ${outcome.reason}`
    }
  }
  return undefined
}

const dropFormulas = (
  doc: Doc,
  ids: readonly Id[],
  pick: (shape: ShapeLayer) => readonly (FormulaField | undefined)[],
) => {
  for (const shape of listShapes(doc, ids)) {
    for (const field of pick(shape))
      if (field !== undefined) delete shape.formulas[field]
  }
}

/** A number set directly, by the Move tool, a drag or a typed number, replaces the formula of what it sets. */
export const releaseFormulas = (doc: Doc, command: Command) => {
  const { type, payload } = command
  if (type === 'move') {
    for (const axis of axes.filter(axis => payload.offset[axis] !== 0))
      dropFormulas(doc, payload.ids, () => [positionFields[axis]])
  } else if (type === 'setPosition')
    dropFormulas(doc, payload.ids, () => [positionFields[payload.axis]])
  else if (type === 'setSize')
    dropFormulas(doc, [payload.id], shape =>
      listLinkedFields(shape.primitive, payload.axis),
    )
  else if (type === 'setDetail')
    dropFormulas(doc, [payload.id], shape => [
      shapeKinds[shape.primitive].detail?.field,
    ])
  else if (type === 'setRotation')
    dropFormulas(doc, [payload.id], () => [turnFields[payload.axis]])
  else if (type === 'setEdgeRadius')
    dropFormulas(doc, [payload.id], () => ['edgeRadius'])
}
