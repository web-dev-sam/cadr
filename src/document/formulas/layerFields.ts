import {
  setDetail,
  setEdgeRadius,
  setPosition,
  setRotation,
  setSize,
} from '../properties'
import { findLinked, shapeKinds } from '../shapes/kinds'
import { listWithin, measureBounds } from '../tree'
import type { Axis, Doc, FormulaField, Id, Layer, ShapeLayer } from '../types'
import type { Outcome } from './expression'

type Setter = (doc: Doc, id: Id, value: number) => void
/** A side of the box round a layer as it prints: its bottom middle along `axis`, plus `share` of its size. */
type Edge = { name: string; axis: Axis; share: number }

export const fieldSetters: Record<FormulaField, Setter> = {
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

export const fieldNames: Record<FormulaField, string> = {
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
// before position, so a position formula holds for the final size.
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

const positionFields: FormulaField[] = ['x', 'y', 'z']
const turnFields: FormulaField[] = ['turnX', 'turnY', 'turnZ']
const groupSizes = ['width', 'depth', 'height']
const edges: Edge[] = [
  { name: 'left', axis: 0, share: -0.5 },
  { name: 'right', axis: 0, share: 0.5 },
  { name: 'front', axis: 1, share: -0.5 },
  { name: 'back', axis: 1, share: 0.5 },
  { name: 'bottom', axis: 2, share: 0 },
  { name: 'top', axis: 2, share: 1 },
]

/** What `Name.` offers after a layer's name: its fields as the properties pane shows them, and its edges. */
export const listLayerFields = (layer: Layer): string[] => {
  const edgeNames = edges.map(edge => edge.name)
  if (layer.kind === 'group')
    return [...positionFields, ...groupSizes, ...edgeNames]
  const kind = shapeKinds[layer.primitive]
  return [
    ...positionFields,
    ...kind.sizes.map(size => size.field),
    ...(kind.detail === undefined ? [] : [kind.detail.field]),
    ...(kind.measureEdgeLimit === undefined ? [] : ['edgeRadius']),
    ...turnFields,
    ...edgeNames,
  ]
}

/** What `field` of layer `id` shows now, or undefined when the layer has no such field. */
export const readLayerField = (doc: Doc, id: Id, field: string) => {
  const layer = doc.nodes[id]
  const bounds = measureBounds(doc, [id])
  if (layer === undefined || bounds === undefined) return undefined
  const { anchor, size } = bounds
  const edge = edges.find(({ name }) => name === field)
  if (edge !== undefined)
    return anchor[edge.axis] + edge.share * size[edge.axis]
  const position = positionFields.findIndex(name => name === field)
  if (position >= 0) return anchor[position]
  if (layer.kind === 'group') {
    const axis = groupSizes.indexOf(field)
    return axis >= 0 ? size[axis] : undefined
  }
  const kind = shapeKinds[layer.primitive]
  const sizeField = kind.sizes.find(({ field: name }) => name === field)
  if (sizeField !== undefined)
    return layer.size[sizeField.axis] * sizeField.share
  if (kind.detail?.field === field) return layer.detail * kind.detail.share
  if (field === 'edgeRadius' && kind.measureEdgeLimit !== undefined)
    return layer.edgeRadius
  const turn = turnFields.findIndex(name => name === field)
  return turn >= 0 ? layer.rotation[turn] : undefined
}

/** The fields setting `field` can change, itself included: the sides linked to it, and what the shape refits from them. */
const listChanged = (
  { primitive }: ShapeLayer,
  field: FormulaField,
): FormulaField[] => {
  const kind = shapeKinds[primitive]
  const sizeField = kind.sizes.find(size => size.field === field)
  if (sizeField === undefined) {
    if (field === 'sides') return ['sides', 'depth', 'edgeRadius']
    if (field === 'topRadius' || field === 'wall') return [field, 'edgeRadius']
    return [field]
  }
  const linked = findLinked(primitive, sizeField.axis)
  const isAcross = sizeField.axis !== 2
  const changed: FormulaField[] = kind.sizes
    .filter(size => linked.includes(size.axis))
    .map(size => size.field)
  if (isAcross && (primitive === 'torus' || primitive === 'capsule'))
    changed.push('height')
  if (isAcross && primitive === 'tube') changed.push('wall')
  return [...changed, 'edgeRadius']
}

/** The formula fields whose result `field` of layer `id` shows: a group's or an edge's are all those of every shape they measure. */
export const listWriters = (
  doc: Doc,
  id: Id,
  field: string,
): { id: Id; field: FormulaField }[] => {
  const layer = doc.nodes[id]
  if (layer === undefined) return []
  if (layer.kind === 'group')
    return listWithin(doc, id).flatMap(inner =>
      formulaFields.map(written => ({ id: inner, field: written })),
    )
  const edge = edges.find(({ name }) => name === field)
  const written = formulaFields.filter(name =>
    edge === undefined
      ? listChanged(layer, name).some(changed => changed === field)
      : !positionFields.includes(name) || name === positionFields[edge.axis],
  )
  return written.map(name => ({ id, field: name }))
}

export const mapLayerNames = (doc: Doc) =>
  new Map(Object.values(doc.nodes).map(layer => [layer.name, layer.id]))

/** Reads `Name.field` in `doc` as it stands, for a formula. */
export const createReader = (doc: Doc) => {
  const ids = mapLayerNames(doc)
  return (name: string, field: string): Outcome => {
    const id = ids.get(name)
    if (id === undefined)
      return { ok: false, reason: `There is no layer ${name}` }
    const value = readLayerField(doc, id, field)
    return value === undefined
      ? { ok: false, reason: `${name} has no ${field}` }
      : { ok: true, value }
  }
}
