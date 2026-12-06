import { findParent, listChildren, listInTreeOrder, listWithin } from './tree'
import type { Doc, Id, Vec3 } from './types'

export type DropPlace = 'before' | 'after' | 'inside'

export type Command =
  | { type: 'move'; payload: { ids: Id[]; offset: Vec3 } }
  | { type: 'rename'; payload: { id: Id; name: string } }
  | { type: 'setHidden'; payload: { id: Id; hidden: boolean } }
  | { type: 'delete'; payload: { ids: Id[] } }
  | { type: 'group'; payload: { ids: Id[]; groupId: Id } }
  | { type: 'ungroup'; payload: { ids: Id[] } }
  | { type: 'reorder'; payload: { ids: Id[]; target: Id; place: DropPlace } }

// Moves add up float error; a micron is far below what a printer resolves.
const roundToMicron = (value: number) => Math.round(value * 1000) / 1000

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

const nameGroup = (doc: Doc) => {
  const names = new Set(Object.values(doc.nodes).map(layer => layer.name))
  let number = 1
  while (names.has(`Group ${number}`)) number += 1
  return `Group ${number}`
}

const moveShapes = (doc: Doc, ids: Id[], offset: Vec3) => {
  for (const id of new Set(ids.flatMap(id => listWithin(doc, id)))) {
    const layer = doc.nodes[id]
    if (layer?.kind !== 'shape') continue
    const [x, y, z] = layer.position
    layer.position = [
      roundToMicron(x + offset[0]),
      roundToMicron(y + offset[1]),
      roundToMicron(z + offset[2]),
    ]
  }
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
  const name = nameGroup(doc)
  doc.nodes[groupId] = {
    id: groupId,
    kind: 'group',
    name,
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

const changeDocument = (doc: Doc, { type, payload }: Command) => {
  if (type === 'move') moveShapes(doc, payload.ids, payload.offset)
  else if (type === 'delete') deleteLayers(doc, payload.ids)
  else if (type === 'group') groupLayers(doc, payload.ids, payload.groupId)
  else if (type === 'ungroup') ungroupLayers(doc, payload.ids)
  else if (type === 'reorder')
    reorderLayers(doc, payload.ids, payload.target, payload.place)
  else {
    const layer = doc.nodes[payload.id]
    if (layer === undefined) return
    if (type === 'setHidden') layer.hidden = payload.hidden
    else if (payload.name.trim() !== '') layer.name = payload.name.trim()
  }
}

/** The document after `command`; the one passed in is left as it was. */
export const applyCommand = (doc: Doc, command: Command): Doc => {
  const draft = structuredClone(doc)
  changeDocument(draft, command)
  return draft
}
