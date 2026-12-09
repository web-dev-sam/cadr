import type { Doc, Id } from '../types'
import { renameReferences } from './expression'
import { formulaFields } from './layerFields'
import { checkLayerName, nameCopy } from './names'

export const mapFormulas = (doc: Doc, rewrite: (text: string) => string) => {
  for (const variable of doc.variables)
    variable.formula = rewrite(variable.formula)
  for (const layer of Object.values(doc.nodes)) {
    if (layer.kind !== 'shape') continue
    for (const field of formulaFields) {
      const text = layer.formulas[field]
      if (text !== undefined) layer.formulas[field] = rewrite(text)
    }
  }
}

export const renameLayer = (doc: Doc, id: Id, name: string) => {
  const layer = doc.nodes[id]
  if (layer === undefined || checkLayerName(doc, name, id) !== undefined) return
  const names = new Map([[layer.name, name]])
  mapFormulas(doc, text => renameReferences(text, names))
  layer.name = name
}

// Pasted copies are renamed apart; copies of layers that use each other use each other's copies.
export const renamePasted = (doc: Doc, clip: Doc) => {
  const taken = new Set(Object.values(doc.nodes).map(layer => layer.name))
  const names = new Map<string, string>()
  for (const layer of Object.values(clip.nodes)) {
    if (clip.root.includes(layer.id) || taken.has(layer.name)) {
      const name = nameCopy(taken, layer.name)
      names.set(layer.name, name)
      layer.name = name
    }
    taken.add(layer.name)
  }
  mapFormulas(clip, text => renameReferences(text, names))
}
