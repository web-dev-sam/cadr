import type { Doc, Variable } from '../types'
import type { Outcome } from './expression'
import { evaluateExpression, listNames, renameInFormula } from './expression'
import {
  applyShapeFormulas,
  checkShapeFormulas,
  formulaFields,
  readValues,
} from './shapeFormulas'

type Solved =
  | { ok: true; values: Map<string, number> }
  | { ok: false; reason: string }

const namePattern = /^[A-Za-z]\w*$/

/** Why `name` cannot be a new variable's name, if it cannot. */
export const checkName = (variables: readonly Variable[], name: string) => {
  if (!namePattern.test(name))
    return 'Start with a letter; then letters, digits or _'
  if (variables.some(variable => variable.name === name))
    return `$${name} already exists`
  return undefined
}

export const nameVariable = (variables: readonly Variable[]) => {
  let number = 1
  while (checkName(variables, `variable_${number}`) !== undefined) number += 1
  return `variable_${number}`
}

/** Every variable worked out, those it uses first; a loop or a formula that fails refuses them all. */
const evaluateVariables = (variables: readonly Variable[]): Solved => {
  const formulas = new Map(
    variables.map(({ name, formula }) => [name, formula]),
  )
  const values = new Map<string, number>()
  const evaluateOne = (name: string, trail: string[]): string | undefined => {
    if (values.has(name)) return undefined
    if (trail.includes(name)) {
      const loop = [...trail.slice(trail.indexOf(name)), name]
      return `Loop: ${loop.map(step => `$${step}`).join(' → ')}`
    }
    const formula = formulas.get(name)
    if (formula === undefined) return `There is no variable $${name}`
    for (const used of listNames(formula)) {
      const reason = evaluateOne(used, [...trail, name])
      if (reason !== undefined) return reason
    }
    const outcome = evaluateExpression(formula, { values })
    if (!outcome.ok) return `$${name}: ${outcome.reason}`
    values.set(name, outcome.value)
    return undefined
  }
  for (const { name } of variables) {
    const reason = evaluateOne(name, [])
    if (reason !== undefined) return { ok: false, reason }
  }
  return { ok: true, values }
}

const planVariables = (doc: Doc, variables: readonly Variable[]): Solved => {
  const solved = evaluateVariables(variables)
  if (!solved.ok) return solved
  const reason = checkShapeFormulas(doc, solved.values)
  return reason === undefined ? solved : { ok: false, reason }
}

const replaceFormula = (doc: Doc, name: string, formula: string) =>
  doc.variables.map(variable =>
    variable.name === name ? { ...variable, formula } : variable,
  )

const withValues = (
  variables: readonly Variable[],
  values: ReadonlyMap<string, number>,
) =>
  variables.map(variable => ({
    ...variable,
    value: values.get(variable.name) ?? variable.value,
  }))

/** What `formula` gives variable `name`, the document's other variables and shapes as they are, or why it can't. */
export const checkVariable = (
  doc: Doc,
  name: string,
  formula: string,
): Outcome => {
  const solved = planVariables(doc, replaceFormula(doc, name, formula))
  if (!solved.ok) return solved
  return { ok: true, value: solved.values.get(name) ?? 0 }
}

const applyVariables = (doc: Doc, variables: readonly Variable[]) => {
  const solved = planVariables(doc, variables)
  if (!solved.ok) return
  doc.variables = withValues(variables, solved.values)
  applyShapeFormulas(doc, solved.values)
}

export const addVariable = (doc: Doc, name: string, formula: string) => {
  if (checkName(doc.variables, name) === undefined)
    applyVariables(doc, [...doc.variables, { name, formula, value: 0 }])
}

export const setVariable = (doc: Doc, name: string, formula: string) => {
  if (doc.variables.some(variable => variable.name === name))
    applyVariables(doc, replaceFormula(doc, name, formula))
}

const listFormulas = (doc: Doc) =>
  Object.values(doc.nodes).flatMap(layer =>
    layer.kind === 'shape' ? [layer.formulas] : [],
  )

export const renameVariable = (doc: Doc, name: string, newName: string) => {
  if (!doc.variables.some(variable => variable.name === name)) return
  if (checkName(doc.variables, newName) !== undefined) return
  for (const variable of doc.variables) {
    variable.formula = renameInFormula(variable.formula, name, newName)
    if (variable.name === name) variable.name = newName
  }
  for (const formulas of listFormulas(doc)) {
    for (const field of formulaFields) {
      const text = formulas[field]
      if (text !== undefined)
        formulas[field] = renameInFormula(text, name, newName)
    }
  }
}

/** Every formula using the variable becomes the number it comes to now, so nothing moves. */
export const deleteVariable = (doc: Doc, name: string) => {
  const isUsing = (text: string) => listNames(text).includes(name)
  doc.variables = doc.variables.flatMap(variable => {
    if (variable.name === name) return []
    if (!isUsing(variable.formula)) return [variable]
    return [{ ...variable, formula: String(variable.value) }]
  })
  for (const formulas of listFormulas(doc)) {
    for (const field of formulaFields)
      if (isUsing(formulas[field] ?? '')) delete formulas[field]
  }
}

/** The variables the formulas use, and those they use in turn, copied. */
export const collectVariables = (
  variables: readonly Variable[],
  formulas: readonly string[],
) => {
  const byName = new Map(variables.map(variable => [variable.name, variable]))
  const needed = new Set<string>()
  const visit = (name: string) => {
    const variable = byName.get(name)
    if (variable === undefined || needed.has(name)) return
    needed.add(name)
    listNames(variable.formula).forEach(visit)
  }
  formulas.flatMap(listNames).forEach(visit)
  return variables.flatMap(variable =>
    needed.has(variable.name) ? [{ ...variable }] : [],
  )
}

/** Adds the pasted variables whose names are free, as numbers if their formulas no longer work, then the pasted shapes' formulas. */
export const pasteVariables = (
  doc: Doc,
  pasted: readonly Variable[],
  ids: readonly string[],
) => {
  const added = pasted.filter(
    ({ name }) => checkName(doc.variables, name) === undefined,
  )
  const merged = [...doc.variables, ...added]
  const solved = evaluateVariables(merged)
  doc.variables = solved.ok
    ? withValues(merged, solved.values)
    : [
        ...doc.variables,
        ...added.map(variable => ({
          ...variable,
          formula: String(variable.value),
        })),
      ]
  applyShapeFormulas(doc, readValues(doc), ids)
}
