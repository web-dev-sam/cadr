import { measureHalfExtents } from '../document/tree'
import type { Axis, Doc, Id, Layer, ShapeLayer, Vec3 } from '../document/types'
import type { Cut, MeshRequest, ShapeGeometry } from './api'

type Placed = { shape: ShapeLayer; centre: Vec3; low: Vec3; high: Vec3 }

const axes: Axis[] = [0, 1, 2]

const combine = (
  first: Vec3,
  second: Vec3,
  join: (one: number, other: number) => number,
): Vec3 => [
  join(first[0], second[0]),
  join(first[1], second[1]),
  join(first[2], second[2]),
]

const place = (shape: ShapeLayer): Placed => {
  const half = measureHalfExtents(shape)
  const [x, y, z] = shape.anchor
  const centre: Vec3 = [x, y, z + half[2]]
  return {
    shape,
    centre,
    low: combine(centre, half, (middle, reach) => middle - reach),
    high: combine(centre, half, (middle, reach) => middle + reach),
  }
}

const describeGeometry = ({
  primitive,
  size,
  edgeRadius,
}: ShapeLayer): ShapeGeometry => ({ primitive, size, edgeRadius })

/** A group of nothing but holes, and groups of them, is a hole of its parent's group. */
const isHoleOnly = (doc: Doc, layer: Layer): boolean =>
  layer.kind === 'shape'
    ? layer.role === 'hole'
    : layer.children.length > 0 &&
      layer.children.every(id => {
        const child = doc.nodes[id]
        return child !== undefined && isHoleOnly(doc, child)
      })

// Hidden holes do not cut, so the cut always matches what is drawn.
const listHoles = (doc: Doc, ids: readonly Id[]): ShapeLayer[] =>
  ids.flatMap(id => {
    const layer = doc.nodes[id]
    if (layer === undefined || layer.hidden || !isHoleOnly(doc, layer))
      return []
    return layer.kind === 'shape' ? [layer] : listHoles(doc, layer.children)
  })

const isOverlapping = (one: Placed, other: Placed) =>
  axes.every(
    axis =>
      one.low[axis] < other.high[axis] && other.low[axis] < one.high[axis],
  )

// Offsets are rounded so that moving a solid together with its holes leaves the cut as it was.
const planSolid = (solid: Placed, holes: readonly Placed[]): MeshRequest => ({
  geometry: describeGeometry(solid.shape),
  cuts: holes
    .filter(hole => isOverlapping(solid, hole))
    .map((hole): Cut => ({
      hole: describeGeometry(hole.shape),
      holeRotation: hole.shape.rotation,
      solidRotation: solid.shape.rotation,
      offset: combine(hole.centre, solid.centre, (to, from) =>
        Number((to - from).toFixed(6)),
      ),
    })),
})

const planGroup = (
  doc: Doc,
  ids: readonly Id[],
  outerHoles: readonly Placed[],
  requests: Record<Id, MeshRequest>,
) => {
  const holes = [...outerHoles, ...listHoles(doc, ids).map(place)]
  for (const id of ids) {
    const layer = doc.nodes[id]
    if (layer?.kind === 'group') planGroup(doc, layer.children, holes, requests)
    else if (layer?.role === 'hole')
      requests[id] = { geometry: describeGeometry(layer), cuts: [] }
    else if (layer !== undefined) requests[id] = planSolid(place(layer), holes)
  }
}

/** Each shape's mesh: a hole as it is, a solid minus the holes of its group and outer groups that reach it. */
export const planCuts = (doc: Doc): Record<Id, MeshRequest> => {
  const requests: Record<Id, MeshRequest> = {}
  planGroup(doc, doc.root, [], requests)
  return requests
}
