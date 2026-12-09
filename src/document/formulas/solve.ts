import { listWithin } from '../tree'
import type { Doc, Id } from '../types'
import { evaluateExpression, listNames, listReferences } from './expression'
import type { Context } from './expression'
import {
  createReader,
  fieldNames,
  fieldSetters,
  formulaFields,
  listWriters,
  mapLayerNames,
} from './layerFields'

type Step = {
  formula: string
  label: string
  title: string
  apply: (value: number) => void
  /** Keeps the number it last came to instead. */
  drop: () => void
}

const createVariableKey = (name: string) => `$${name}`
const createFieldKey = (id: Id, field: string) => `${id} ${field}`

const readValues = (doc: Doc) =>
  new Map(doc.variables.map(({ name, value }) => [name, value]))

export const createContext = (doc: Doc): Context => ({
  values: readValues(doc),
  read: createReader(doc),
})

// Formulas that use nothing of each other keep the order they always ran in.
const listSteps = (doc: Doc) => {
  const steps = new Map<string, Step>()
  for (const variable of doc.variables) {
    const label = `$${variable.name}`
    steps.set(createVariableKey(variable.name), {
      formula: variable.formula,
      label,
      title: label,
      apply: value => {
        variable.value = value
      },
      drop: () => {
        variable.formula = String(variable.value)
      },
    })
  }
  const shapes = doc.root
    .flatMap(id => listWithin(doc, id))
    .flatMap(id => {
      const layer = doc.nodes[id]
      return layer?.kind === 'shape' ? [layer] : []
    })
  for (const field of formulaFields) {
    for (const shape of shapes) {
      const formula = shape.formulas[field]
      if (formula === undefined) continue
      steps.set(createFieldKey(shape.id, field), {
        formula,
        label: `${shape.name}.${field}`,
        title: `${shape.name} ${fieldNames[field]}`,
        apply: value => fieldSetters[field](doc, shape.id, value),
        drop: () => {
          delete shape.formulas[field]
        },
      })
    }
  }
  return steps
}

/** Strict: the first formula failing, or a loop, stops it and says why. Otherwise one failing, or
 * closing a loop, keeps the number it last came to. */
export const evaluateFormulas = (doc: Doc, isStrict: boolean) => {
  const steps = listSteps(doc)
  const ids = mapLayerNames(doc)
  const read = createReader(doc)
  const done = new Set<string>()
  const listUses = (formula: string) => [
    ...listNames(formula).map(createVariableKey),
    ...listReferences(formula).flatMap(({ layer, field }) => {
      const id = ids.get(layer)
      return id === undefined
        ? []
        : listWriters(doc, id, field).map(writer =>
            createFieldKey(writer.id, writer.field),
          )
    }),
  ]
  const evaluateStep = (key: string, trail: string[]): string | undefined => {
    const step = steps.get(key)
    if (step === undefined || done.has(key)) return undefined
    if (trail.includes(key)) {
      const loop = [...trail.slice(trail.indexOf(key)), key]
      return `Loop: ${loop.map(looped => steps.get(looped)?.label).join(' → ')}`
    }
    for (const used of listUses(step.formula)) {
      const reason = evaluateStep(used, [...trail, key])
      if (reason === undefined) continue
      if (isStrict) return reason
      step.drop()
      done.add(key)
      return undefined
    }
    done.add(key)
    const values = readValues(doc)
    const outcome = evaluateExpression(step.formula, { values, read })
    if (outcome.ok) step.apply(outcome.value)
    else if (isStrict) return `${step.title}: ${outcome.reason}`
    else step.drop()
    return undefined
  }
  for (const key of steps.keys()) {
    const reason = evaluateStep(key, [])
    if (reason !== undefined) return reason
  }
  return undefined
}

/** Makes `change` to a copy of `doc` and keeps it only if every formula still works out; why not, if not. */
export const changeIfSolved = (doc: Doc, change: (draft: Doc) => void) => {
  const draft = structuredClone(doc)
  change(draft)
  const reason = evaluateFormulas(draft, true)
  if (reason === undefined) Object.assign(doc, draft)
  return reason
}
