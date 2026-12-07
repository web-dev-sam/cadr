import { measureExtents } from './shapes/extents'
import type { Axis, Doc, Id, Vec3 } from './types'

export const findParent = (doc: Doc, id: Id): Id | undefined =>
  Object.values(doc.nodes).find(
    layer => layer.kind === 'group' && layer.children.includes(id),
  )?.id

export const listChildren = (doc: Doc, parent: Id | undefined): Id[] => {
  if (parent === undefined) return doc.root
  const layer = doc.nodes[parent]
  return layer?.kind === 'group' ? layer.children : []
}

export const listWithin = (doc: Doc, id: Id): Id[] => {
  const layer = doc.nodes[id]
  if (layer === undefined) return []
  if (layer.kind === 'shape') return [id]
  return [id, ...layer.children.flatMap(child => listWithin(doc, child))]
}

export const listInTreeOrder = (doc: Doc): Id[] =>
  doc.root.flatMap(id => listWithin(doc, id))

/** The bottom middle and size of the box round what `ids` print as turned; holes and intersects only when nothing else. */
export const measureBounds = (
  doc: Doc,
  ids: readonly Id[],
): { anchor: Vec3; size: Vec3 } | undefined => {
  const shapes = ids
    .flatMap(id => listWithin(doc, id))
    .flatMap(id => {
      const layer = doc.nodes[id]
      return layer?.kind === 'shape' ? [layer] : []
    })
  const printed = shapes.filter(shape => shape.role === 'solid')
  const measured = printed.length > 0 ? printed : shapes
  if (measured.length === 0) return undefined
  const boxes = measured.map(shape => {
    const { low, high } = measureExtents(shape)
    const [halfX, halfY] = [(high[0] - low[0]) / 2, (high[1] - low[1]) / 2]
    const [x, y, z] = shape.anchor
    return {
      low: [x - halfX, y - halfY, z] satisfies Vec3,
      high: [x + halfX, y + halfY, z + high[2] - low[2]] satisfies Vec3,
    }
  })
  const findSpan = (axis: Axis) => {
    const low = Math.min(...boxes.map(box => box.low[axis]))
    const high = Math.max(...boxes.map(box => box.high[axis]))
    return { low, high, middle: (low + high) / 2, size: high - low }
  }
  const [spanX, spanY, spanZ] = [findSpan(0), findSpan(1), findSpan(2)]
  return {
    anchor: [spanX.middle, spanY.middle, spanZ.low],
    size: [spanX.size, spanY.size, spanZ.size],
  }
}
