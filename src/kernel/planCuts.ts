import { measureHalfExtents } from '../document/tree'
import type { Axis, Doc, Id, Layer, ShapeLayer, Vec3 } from '../document/types'
import type { MeshRequest, ShapeGeometry, Tool } from './api'

type Placed = { shape: ShapeLayer; centre: Vec3; low: Vec3; high: Vec3 }
type Tools = { holes: readonly Placed[]; clips: readonly (readonly Placed[])[] }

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

/** A group of nothing but holes, and groups of them, is a hole of its parent's group. */
const isHoleOnly = (doc: Doc, layer: Layer): boolean =>
  layer.kind === 'shape'
    ? layer.role === 'hole'
    : layer.children.length > 0 &&
      layer.children.every(id => {
        const child = doc.nodes[id]
        return child !== undefined && isHoleOnly(doc, child)
      })

// Hidden holes and clips do nothing, so the result always matches what is drawn.
const listHoles = (doc: Doc, ids: readonly Id[]): ShapeLayer[] =>
  ids.flatMap(id => {
    const layer = doc.nodes[id]
    if (layer === undefined || layer.hidden || !isHoleOnly(doc, layer))
      return []
    return layer.kind === 'shape' ? [layer] : listHoles(doc, layer.children)
  })

const listClips = (doc: Doc, ids: readonly Id[]): ShapeLayer[] =>
  ids.flatMap(id => {
    const layer = doc.nodes[id]
    return layer?.kind === 'shape' && layer.role === 'clip' && !layer.hidden
      ? [layer]
      : []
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

const planSolid = (solid: Placed, { holes, clips }: Tools): MeshRequest => {
  const placedHoles = placeTools(solid, holes)
  const placedClips = clips.map(level => placeTools(solid, level))
  const hasTools = placedHoles.length > 0 || placedClips.length > 0
  return {
    geometry: describeGeometry(solid.shape),
    rotation: hasTools ? solid.shape.rotation : unturned,
    holes: placedHoles,
    clips: placedClips,
  }
}

const planGroup = (
  doc: Doc,
  ids: readonly Id[],
  outer: Tools,
  requests: Record<Id, MeshRequest>,
) => {
  const ownClips = listClips(doc, ids).map(place)
  const tools: Tools = {
    holes: [...outer.holes, ...listHoles(doc, ids).map(place)],
    clips: ownClips.length > 0 ? [...outer.clips, ownClips] : outer.clips,
  }
  for (const id of ids) {
    const layer = doc.nodes[id]
    if (layer?.kind === 'group') planGroup(doc, layer.children, tools, requests)
    else if (layer?.role === 'hole') {
      const geometry = describeGeometry(layer)
      requests[id] = { geometry, rotation: unturned, holes: [], clips: [] }
    } else if (layer?.role === 'clip')
      requests[id] = planSolid(place(layer), { ...tools, clips: outer.clips })
    else if (layer !== undefined) requests[id] = planSolid(place(layer), tools)
  }
}

/**
 * Each shape's mesh: a hole as it is; a solid minus the holes of its group and outer groups that reach
 * it, trimmed to the inside of their clips. Clips of one group keep what is inside any of them.
 */
export const planCuts = (doc: Doc): Record<Id, MeshRequest> => {
  const requests: Record<Id, MeshRequest> = {}
  planGroup(doc, doc.root, { holes: [], clips: [] }, requests)
  return requests
}
