import type { Command } from '../commands'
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
import type { Outcome } from './expression'
import { fieldSetters, readLayerField } from './layerFields'
import { changeIfSolved, createContext, evaluateFormulas } from './solve'

const axes: Axis[] = [0, 1, 2]
const positionFields: Record<Axis, FormulaField> = { 0: 'x', 1: 'y', 2: 'z' }
const turnFields: Record<Axis, FormulaField> = {
  0: 'turnX',
  1: 'turnY',
  2: 'turnZ',
}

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

const placeFormula = (doc: Doc, id: Id, field: FormulaField, text: string) => {
  const shape = doc.nodes[id]
  const outcome = evaluateExpression(text, createContext(doc))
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

/** Sets a shape field to what `text` comes to, keeping `text` if it is a formula; text that fails, or
 * makes another formula fail, changes nothing. */
export const setFormula = (
  doc: Doc,
  id: Id,
  field: FormulaField,
  text: string,
) => {
  changeIfSolved(doc, draft => placeFormula(draft, id, field, text))
}

/** What a shape field shows once `text` is typed into it, every formula worked out again; or why it can't take it. */
export const checkFormula = (
  doc: Doc,
  id: Id,
  field: FormulaField,
  text: string,
): Outcome => {
  const typed = evaluateExpression(text, createContext(doc))
  if (!typed.ok) return typed
  const draft = structuredClone(doc)
  placeFormula(draft, id, field, text)
  const reason = evaluateFormulas(draft, true)
  if (reason !== undefined) return { ok: false, reason }
  return { ok: true, value: readLayerField(draft, id, field) ?? typed.value }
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
