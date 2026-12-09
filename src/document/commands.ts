import { nameNext } from './formulas/names'
import { renameLayer, renamePasted } from './formulas/renaming'
import { releaseFormulas, setFormula } from './formulas/shapeFormulas'
import { evaluateFormulas } from './formulas/solve'
import {
  addVariable,
  collectVariables,
  deleteVariable,
  pasteVariables,
  renameVariable,
  setVariable,
} from './formulas/variables'
import {
  addShape,
  moveShapes,
  setDetail,
  setEdgeRadius,
  setPosition,
  setRole,
  setRotation,
  setSize,
} from './properties'
import { findParent, listChildren, listInTreeOrder, listWithin } from './tree'
import type {
  Axis,
  Doc,
  FormulaField,
  Id,
  Layer,
  Primitive,
  Role,
  Vec3,
} from './types'

export type DropPlace = 'before' | 'after' | 'inside'

export type Command =
  | { type: 'add'; payload: { id: Id; primitive: Primitive; anchor: Vec3 } }
  | { type: 'move'; payload: { ids: Id[]; offset: Vec3 } }
  | { type: 'setPosition'; payload: { ids: Id[]; axis: Axis; value: number } }
  | { type: 'setSize'; payload: { id: Id; axis: Axis; value: number } }
  | { type: 'setDetail'; payload: { id: Id; value: number } }
  | { type: 'setRotation'; payload: { id: Id; axis: Axis; value: number } }
  | { type: 'setEdgeRadius'; payload: { id: Id; radius: number } }
  | { type: 'setRole'; payload: { ids: Id[]; role: Role } }
  | { type: 'rename'; payload: { id: Id; name: string } }
  | { type: 'setHidden'; payload: { id: Id; hidden: boolean } }
  | { type: 'delete'; payload: { ids: Id[] } }
  | { type: 'group'; payload: { ids: Id[]; groupId: Id } }
  | { type: 'ungroup'; payload: { ids: Id[] } }
  | { type: 'reorder'; payload: { ids: Id[]; target: Id; place: DropPlace } }
  | { type: 'paste'; payload: { clip: Doc; parent: Id | undefined } }
  | {
      type: 'setFormula'
      payload: { id: Id; field: FormulaField; text: string }
    }
  | { type: 'addVariable'; payload: { name: string; formula: string } }
  | { type: 'setVariable'; payload: { name: string; formula: string } }
  | { type: 'renameVariable'; payload: { name: string; newName: string } }
  | { type: 'deleteVariable'; payload: { name: string } }

/** The given layers minus those inside another of them, in tree order: they go along with it. */
const listOutermost = (doc: Doc, ids: readonly Id[]): Id[] => {
  const chosen = new Set(ids.filter(id => id in doc.nodes))
  const inside = new Set(
    [...chosen].flatMap(id => listWithin(doc, id).slice(1)),
  )
  return listInTreeOrder(doc).filter(id => chosen.has(id) && !inside.has(id))
}

const removeFromParent = (doc: Doc, id: Id) => {
  const siblings = listChildren(doc, findParent(doc, id))
  siblings.splice(siblings.indexOf(id), 1)
}

const deleteLayers = (doc: Doc, ids: Id[]) => {
  for (const id of listOutermost(doc, ids)) {
    removeFromParent(doc, id)
    for (const inner of listWithin(doc, id)) delete doc.nodes[inner]
  }
}

/** Wraps the layers in a new group where the first of them, in tree order, was. */
const groupLayers = (doc: Doc, ids: Id[], groupId: Id) => {
  const members = listOutermost(doc, ids)
  const [first] = members
  if (first === undefined || groupId in doc.nodes) return
  const parent = findParent(doc, first)
  const index = listChildren(doc, parent).indexOf(first)
  for (const id of members) removeFromParent(doc, id)
  doc.nodes[groupId] = {
    id: groupId,
    kind: 'group',
    name: nameNext(doc, 'Group'),
    hidden: false,
    children: members,
  }
  listChildren(doc, parent).splice(index, 0, groupId)
}

const ungroupLayers = (doc: Doc, ids: Id[]) => {
  for (const id of ids) {
    const layer = doc.nodes[id]
    if (layer?.kind !== 'group') continue
    const siblings = listChildren(doc, findParent(doc, id))
    siblings.splice(siblings.indexOf(id), 1, ...layer.children)
    delete doc.nodes[id]
  }
}

const reorderLayers = (doc: Doc, ids: Id[], target: Id, place: DropPlace) => {
  const moving = listOutermost(doc, ids)
  const targetLayer = doc.nodes[target]
  if (targetLayer === undefined || moving.length === 0) return
  if (moving.some(id => listWithin(doc, id).includes(target))) return
  if (place === 'inside' && targetLayer.kind !== 'group') return
  for (const id of moving) removeFromParent(doc, id)
  if (place === 'inside') {
    listChildren(doc, target).unshift(...moving)
    return
  }
  const siblings = listChildren(doc, findParent(doc, target))
  const index = siblings.indexOf(target) + (place === 'after' ? 1 : 0)
  siblings.splice(index, 0, ...moving)
}

/** The layers in `ids` with everything inside them and the variables their formulas use, as a document of their own that later edits leave alone. */
export const copyLayers = (doc: Doc, ids: readonly Id[]): Doc => {
  const root = listOutermost(doc, ids)
  const layers = root
    .flatMap(id => listWithin(doc, id))
    .flatMap(id => {
      const layer = doc.nodes[id]
      return layer === undefined ? [] : [structuredClone(layer)]
    })
  const formulas = layers.flatMap(layer =>
    layer.kind === 'shape' ? Object.values(layer.formulas) : [],
  )
  return {
    nodes: Object.fromEntries(layers.map(layer => [layer.id, layer])),
    root,
    variables: collectVariables(doc.variables, formulas),
  }
}

/** `clip` with a fresh id for every layer, so it can be pasted more than once. */
export const renewIds = (clip: Doc, createId: () => Id): Doc => {
  const fresh = new Map(Object.keys(clip.nodes).map(id => [id, createId()]))
  const swap = (id: Id) => fresh.get(id) ?? id
  const nodes = Object.fromEntries(
    Object.values(clip.nodes).map(layer => {
      const id = swap(layer.id)
      const renewed: Layer =
        layer.kind === 'group'
          ? { ...layer, id, children: layer.children.map(swap) }
          : { ...layer, id }
      return [id, renewed]
    }),
  )
  return { nodes, root: clip.root.map(swap), variables: clip.variables }
}

/** Adds the copied layers at the end of `parent`, the top level without one, each under a name of its own. */
const pasteLayers = (doc: Doc, clip: Doc, parent: Id | undefined) => {
  if (Object.keys(clip.nodes).some(id => id in doc.nodes)) return
  if (parent !== undefined && doc.nodes[parent]?.kind !== 'group') return
  const pasted = structuredClone(clip)
  renamePasted(doc, pasted)
  Object.assign(doc.nodes, pasted.nodes)
  listChildren(doc, parent).push(...pasted.root)
  pasteVariables(doc, pasted.variables)
}

const changeLayer = (doc: Doc, command: Command) => {
  if (command.type === 'rename')
    renameLayer(doc, command.payload.id, command.payload.name.trim())
  else if (command.type === 'setHidden') {
    const layer = doc.nodes[command.payload.id]
    if (layer !== undefined) layer.hidden = command.payload.hidden
  }
}

const changeFormulas = (doc: Doc, command: Command) => {
  const { type, payload } = command
  if (type === 'setFormula')
    setFormula(doc, payload.id, payload.field, payload.text)
  else if (type === 'addVariable')
    addVariable(doc, payload.name, payload.formula)
  else if (type === 'setVariable')
    setVariable(doc, payload.name, payload.formula)
  else if (type === 'renameVariable')
    renameVariable(doc, payload.name, payload.newName)
  else if (type === 'deleteVariable') deleteVariable(doc, payload.name)
  else changeLayer(doc, command)
}

const changeDocument = (doc: Doc, command: Command) => {
  const { type, payload } = command
  if (type === 'add')
    addShape(doc, payload.id, payload.primitive, payload.anchor)
  else if (type === 'move') moveShapes(doc, payload.ids, payload.offset)
  else if (type === 'setPosition')
    setPosition(doc, payload.ids, payload.axis, payload.value)
  else if (type === 'setSize')
    setSize(doc, payload.id, payload.axis, payload.value)
  else if (type === 'setDetail') setDetail(doc, payload.id, payload.value)
  else if (type === 'setRotation')
    setRotation(doc, payload.id, payload.axis, payload.value)
  else if (type === 'setEdgeRadius')
    setEdgeRadius(doc, payload.id, payload.radius)
  else if (type === 'setRole') setRole(doc, payload.ids, payload.role)
  else if (type === 'delete') deleteLayers(doc, payload.ids)
  else if (type === 'group') groupLayers(doc, payload.ids, payload.groupId)
  else if (type === 'ungroup') ungroupLayers(doc, payload.ids)
  else if (type === 'reorder')
    reorderLayers(doc, payload.ids, payload.target, payload.place)
  else if (type === 'paste') pasteLayers(doc, payload.clip, payload.parent)
  else changeFormulas(doc, command)
}

/** The document after `command`, every formula worked out again; the one passed in is left as it was. */
export const applyCommand = (doc: Doc, command: Command): Doc => {
  const draft = structuredClone(doc)
  changeDocument(draft, command)
  releaseFormulas(draft, command)
  evaluateFormulas(draft, false)
  return draft
}
