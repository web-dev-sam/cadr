import { measureHalfExtents } from '../document/tree'
import type {
  Axis,
  Doc,
  Id,
  Layer,
  Role,
  ShapeLayer,
  Vec3,
} from '../document/types'
import type { MeshRequest, ShapeGeometry, Tool } from './api'

type Placed = { shape: ShapeLayer; centre: Vec3; low: Vec3; high: Vec3 }
type Tools = {
  holes: readonly Placed[]
  intersects: readonly (readonly Placed[])[]
}

const axes: Axis[] = [0, 1, 2]
const unturned: Vec3 = [0, 0, 0]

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

/** A group of nothing but holes (or intersects), and groups of them, is a hole (or intersect) of its parent's group. */
const isRoleOnly = (doc: Doc, layer: Layer, role: Role): boolean =>
  layer.kind === 'shape'
    ? layer.role === role
    : layer.children.length > 0 &&
      layer.children.every(id => {
        const child = doc.nodes[id]
        return child !== undefined && isRoleOnly(doc, child, role)
      })

// Hidden holes and intersects do nothing, so the result always matches what is drawn.
const listTools = (doc: Doc, ids: readonly Id[], role: Role): ShapeLayer[] =>
  ids.flatMap(id => {
    const layer = doc.nodes[id]
    if (layer === undefined || layer.hidden || !isRoleOnly(doc, layer, role))
      return []
    return layer.kind === 'shape'
      ? [layer]
      : listTools(doc, layer.children, role)
  })

const isOverlapping = (one: Placed, other: Placed) =>
  axes.every(
    axis =>
      one.low[axis] < other.high[axis] && other.low[axis] < one.high[axis],
  )

// Offsets are rounded so that moving a solid together with its tools leaves the result as it was.
const placeTools = (solid: Placed, tools: readonly Placed[]) =>
  tools
    .filter(tool => isOverlapping(solid, tool))
    .map((tool): Tool => ({
      geometry: describeGeometry(tool.shape),
      rotation: tool.shape.rotation,
      offset: combine(tool.centre, solid.centre, (to, from) =>
        Number((to - from).toFixed(6)),
      ),
    }))

const planSolid = (
  solid: Placed,
  { holes, intersects }: Tools,
): MeshRequest => {
  const placedHoles = placeTools(solid, holes)
  const placedIntersects = intersects.map(level => placeTools(solid, level))
  const hasTools = placedHoles.length > 0 || placedIntersects.length > 0
  return {
    geometry: describeGeometry(solid.shape),
    rotation: hasTools ? solid.shape.rotation : unturned,
    holes: placedHoles,
    intersects: placedIntersects,
  }
}

const planGroup = (
  doc: Doc,
  ids: readonly Id[],
  outer: Tools,
  requests: Record<Id, MeshRequest>,
) => {
  const ownIntersects = listTools(doc, ids, 'intersect').map(place)
  const tools: Tools = {
    holes: [...outer.holes, ...listTools(doc, ids, 'hole').map(place)],
    intersects:
      ownIntersects.length > 0
        ? [...outer.intersects, ownIntersects]
        : outer.intersects,
  }
  for (const id of ids) {
    const layer = doc.nodes[id]
    if (layer?.kind === 'group') planGroup(doc, layer.children, tools, requests)
    else if (layer?.role === 'solid')
      requests[id] = planSolid(place(layer), tools)
    else if (layer !== undefined) {
      const geometry = describeGeometry(layer)
      requests[id] = { geometry, rotation: unturned, holes: [], intersects: [] }
    }
  }
}

/**
 * Each shape's mesh: a hole or intersect as it is; a solid minus the holes of its group and outer
 * groups that reach it, kept to what is inside any intersect of each group around it.
 */
export const planCuts = (doc: Doc): Record<Id, MeshRequest> => {
  const requests: Record<Id, MeshRequest> = {}
  planGroup(doc, doc.root, { holes: [], intersects: [] }, requests)
  return requests
}
