import { findCentre } from '../document/shapes/extents'
import type { Doc, Id, ShapeLayer } from '../document/types'
import type { PrintPart } from '../kernel/api'
import { planCuts } from '../kernel/planCuts'

export type PrintObject = { name: string; parts: PrintPart[] }

const listPrinted = (doc: Doc, id: Id): ShapeLayer[] => {
  const layer = doc.nodes[id]
  if (layer === undefined || layer.hidden) return []
  if (layer.kind === 'group')
    return layer.children.flatMap(child => listPrinted(doc, child))
  return layer.role === 'solid' ? [layer] : []
}

/** One object per top-level layer that prints anything: its solids as cut, intersected and placed. */
export const planExport = (doc: Doc): PrintObject[] => {
  const requests = planCuts(doc)
  return doc.root.flatMap(id => {
    const parts = listPrinted(doc, id).flatMap((shape): PrintPart[] => {
      const request = requests[shape.id]
      if (request === undefined) return []
      return [{ request, rotation: shape.rotation, centre: findCentre(shape) }]
    })
    const name = doc.nodes[id]?.name ?? ''
    return parts.length === 0 ? [] : [{ name, parts }]
  })
}
