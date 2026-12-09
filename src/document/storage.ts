import { formulaFields } from './formulas/layerFields'
import { checkName, normalizeLayerNames } from './formulas/names'
import { measureExtents } from './shapes/extents'
import { isPrimitive, shapeKinds } from './shapes/kinds'
import type { Doc, Id, Layer, ShapeLayer, Variable, Vec3 } from './types'

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isVec3 = (value: unknown): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every(number => typeof number === 'number' && Number.isFinite(number))

const isIdList = (value: unknown): value is Id[] =>
  Array.isArray(value) && value.every(id => typeof id === 'string')

type Turned = Pick<
  ShapeLayer,
  'primitive' | 'size' | 'detail' | 'rotation' | 'edgeRadius'
>

// Older documents placed a shape before turning it, first by a corner, later by its bottom centre,
// and turned it about its middle; that middle stays where it was.
const readAnchor = (
  { anchor, base, position }: Record<string, unknown>,
  shape: Turned,
): Vec3 | undefined => {
  if (isVec3(anchor)) return anchor
  const [width, depth, height] = shape.size
  const bottom: Vec3 | undefined = isVec3(base)
    ? base
    : isVec3(position)
      ? [position[0] + width / 2, position[1] + depth / 2, position[2]]
      : undefined
  if (bottom === undefined) return undefined
  const lowest = bottom[2] + height / 2 + measureExtents(shape).low[2]
  return [bottom[0], bottom[1], Math.round(lowest * 1000) / 1000]
}

const readFormulas = (value: unknown): ShapeLayer['formulas'] | undefined => {
  if (!isRecord(value)) return undefined
  const formulas: ShapeLayer['formulas'] = {}
  for (const field of formulaFields) {
    const text = value[field]
    if (typeof text === 'string') formulas[field] = text
  }
  return formulas
}

const readVariables = (value: unknown): Variable[] | undefined => {
  if (!Array.isArray(value)) return undefined
  const variables: Variable[] = []
  for (const item of value) {
    if (!isRecord(item)) return undefined
    const { name, formula, value: number } = item
    if (typeof name !== 'string' || typeof formula !== 'string')
      return undefined
    if (typeof number !== 'number' || !Number.isFinite(number)) return undefined
    if (checkName(variables, name) !== undefined) return undefined
    variables.push({ name, formula, value: number })
  }
  return variables
}

const readLayer = (value: unknown): Layer | undefined => {
  if (!isRecord(value)) return undefined
  const { id, kind, name, hidden } = value
  if (typeof id !== 'string' || typeof name !== 'string') return undefined
  if (typeof hidden !== 'boolean') return undefined
  const { children, primitive, size } = value
  if (kind === 'group')
    return isIdList(children) ? { id, kind, name, hidden, children } : undefined
  if (kind !== 'shape' || !isVec3(size)) return undefined
  if (!isPrimitive(primitive)) return undefined
  const {
    rotation = [0, 0, 0],
    edgeRadius = 0,
    role: saved = 'solid',
    detail = shapeKinds[primitive].detail?.first ?? 0,
  } = value
  if (!isVec3(rotation) || typeof edgeRadius !== 'number') return undefined
  if (typeof detail !== 'number') return undefined
  // Older documents call the intersect role 'clip'.
  const role = saved === 'clip' ? 'intersect' : saved
  if (role !== 'solid' && role !== 'hole' && role !== 'intersect')
    return undefined
  const turned = { primitive, size, detail, rotation, edgeRadius }
  const anchor = readAnchor(value, turned)
  const formulas = readFormulas(value.formulas ?? {})
  if (anchor === undefined || formulas === undefined) return undefined
  return {
    id,
    kind,
    name,
    hidden,
    primitive,
    size,
    detail,
    anchor,
    rotation,
    edgeRadius,
    role,
    formulas,
  }
}

/** Every layer is reached from the top level exactly once: no cycles, strays or shared children. */
const isWholeTree = (doc: Doc) => {
  const reached = new Set<Id>()
  const reach = (ids: readonly Id[]): boolean =>
    ids.every(id => {
      const layer = doc.nodes[id]
      if (layer === undefined || reached.has(id)) return false
      reached.add(id)
      return layer.kind === 'shape' || reach(layer.children)
    })
  return reach(doc.root) && reached.size === Object.keys(doc.nodes).length
}

/** The document saved as JSON, or undefined when the text is not a whole, valid document. */
export const readDocument = (text: string): Doc | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  return readParsedDocument(parsed)
}

/** The document a parsed JSON value holds, or undefined when it is not a whole, valid document. */
export const readParsedDocument = (parsed: unknown): Doc | undefined => {
  if (!isRecord(parsed)) return undefined
  const { nodes, root, variables: saved = [] } = parsed
  const variables = readVariables(saved)
  if (!isRecord(nodes) || !isIdList(root) || variables === undefined)
    return undefined
  const layers: Record<Id, Layer> = {}
  for (const [id, value] of Object.entries(nodes)) {
    const layer = readLayer(value)
    if (layer?.id !== id) return undefined
    layers[id] = layer
  }
  const doc = { nodes: layers, root, variables }
  if (!isWholeTree(doc)) return undefined
  normalizeLayerNames(Object.values(layers))
  return doc
}
