import type { Doc, Id, Layer, Vec3 } from './types'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isVec3 = (value: unknown): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every(number => typeof number === 'number' && Number.isFinite(number))

const isIdList = (value: unknown): value is Id[] =>
  Array.isArray(value) && value.every(id => typeof id === 'string')

const readLayer = (value: unknown): Layer | undefined => {
  if (!isRecord(value)) return undefined
  const { id, kind, name, hidden } = value
  if (typeof id !== 'string' || typeof name !== 'string') return undefined
  if (typeof hidden !== 'boolean') return undefined
  const { children, primitive, size, position } = value
  if (kind === 'group')
    return isIdList(children) ? { id, kind, name, hidden, children } : undefined
  if (kind !== 'shape' || !isVec3(size) || !isVec3(position)) return undefined
  if (primitive !== 'box' && primitive !== 'cylinder') return undefined
  return { id, kind, name, hidden, primitive, size, position }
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
  if (!isRecord(parsed)) return undefined
  const { nodes, root } = parsed
  if (!isRecord(nodes) || !isIdList(root)) return undefined
  const layers: Record<Id, Layer> = {}
  for (const [id, value] of Object.entries(nodes)) {
    const layer = readLayer(value)
    if (layer?.id !== id) return undefined
    layers[id] = layer
  }
  const doc = { nodes: layers, root }
  return isWholeTree(doc) ? doc : undefined
}
