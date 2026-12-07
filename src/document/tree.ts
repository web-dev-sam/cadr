import type { Axis, Doc, Id, ShapeLayer, Vec3 } from './types'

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

/** Rows are world X, Y, Z; columns the shape's own axes. Turns X, then Y, then Z, as three.js does. */
export const createTurnMatrix = ([turnX, turnY, turnZ]: Vec3): [
  Vec3,
  Vec3,
  Vec3,
] => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180
  const [cosX, sinX] = [Math.cos(toRadians(turnX)), Math.sin(toRadians(turnX))]
  const [cosY, sinY] = [Math.cos(toRadians(turnY)), Math.sin(toRadians(turnY))]
  const [cosZ, sinZ] = [Math.cos(toRadians(turnZ)), Math.sin(toRadians(turnZ))]
  return [
    [cosY * cosZ, -cosY * sinZ, sinY],
    [
      cosX * sinZ + sinX * cosZ * sinY,
      cosX * cosZ - sinX * sinZ * sinY,
      -sinX * cosY,
    ],
    [
      sinX * sinZ - cosX * cosZ * sinY,
      sinX * cosZ + cosX * sinZ * sinY,
      cosX * cosY,
    ],
  ]
}

/**
 * Half the size of the box around the turned shape, exact: a rounded box or cylinder is a smaller
 * sharp one grown by the edge radius every way, so its extent is the sharp one's plus the radius.
 */
export const measureHalfExtents = ({
  primitive,
  size: [width, depth, height],
  rotation,
  edgeRadius,
}: Pick<
  ShapeLayer,
  'primitive' | 'size' | 'rotation' | 'edgeRadius'
>): Vec3 => {
  if (primitive === 'sphere') return [width / 2, width / 2, width / 2]
  const turn = createTurnMatrix(rotation)
  const measureAlong = ([alongX, alongY, alongZ]: Vec3) => {
    if (primitive === 'box')
      return (
        Math.abs(alongX) * (width / 2 - edgeRadius) +
        Math.abs(alongY) * (depth / 2 - edgeRadius) +
        Math.abs(alongZ) * (height / 2 - edgeRadius) +
        edgeRadius
      )
    const across = Math.sqrt(Math.max(0, 1 - alongZ * alongZ))
    return (
      Math.abs(alongZ) * (height / 2 - edgeRadius) +
      across * (width / 2 - edgeRadius) +
      edgeRadius
    )
  }
  const [rowX, rowY, rowZ] = turn
  return [measureAlong(rowX), measureAlong(rowY), measureAlong(rowZ)]
}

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
  const boxes = measured.map(({ anchor, ...shape }) => {
    const [halfX, halfY, halfZ] = measureHalfExtents(shape)
    const [x, y, z] = anchor
    const low: Vec3 = [x - halfX, y - halfY, z]
    const high: Vec3 = [x + halfX, y + halfY, z + 2 * halfZ]
    return { low, high }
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
