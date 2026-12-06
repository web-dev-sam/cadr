import type { Doc, Id, Layer, ShapeLayer } from './types'

export const isShape = (layer: Layer): layer is ShapeLayer =>
  layer.kind === 'shape'

export const findParent = (doc: Doc, id: Id): Id | undefined =>
  Object.values(doc.nodes).find(
    layer => layer.kind === 'group' && layer.children.includes(id),
  )?.id

export const listChildren = (doc: Doc, parent: Id | undefined): Id[] => {
  if (parent === undefined) return doc.root
  const layer = doc.nodes[parent]
  return layer?.kind === 'group' ? layer.children : []
}

/** `id` and every layer inside it, each group before its children. */
export const listWithin = (doc: Doc, id: Id): Id[] => {
  const layer = doc.nodes[id]
  if (layer === undefined) return []
  if (layer.kind === 'shape') return [id]
  return [id, ...layer.children.flatMap(child => listWithin(doc, child))]
}

export const listInTreeOrder = (doc: Doc): Id[] =>
  doc.root.flatMap(id => listWithin(doc, id))
