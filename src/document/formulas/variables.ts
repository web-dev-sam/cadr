import type { Doc, Variable } from '../types'
import type { Outcome } from './expression'
import { evaluateExpression, listNames, renameInFormula } from './expression'
import { checkName } from './names'
import { mapFormulas } from './renaming'
import { changeIfSolved, createContext, evaluateFormulas } from './solve'

const replaceFormula = (doc: Doc, name: string, formula: string) =>
  doc.variables.map(variable =>
    variable.name === name ? { ...variable, formula } : variable,
  )

export const checkVariable = (
  doc: Doc,
  name: string,
  formula: string,
): Outcome => {
  const typed = evaluateExpression(formula, createContext(doc))
  if (!typed.ok) return typed
  const draft = structuredClone(doc)
  draft.variables = replaceFormula(draft, name, formula)
  const reason = evaluateFormulas(draft, true)
  if (reason !== undefined) return { ok: false, reason }
  const solved = draft.variables.find(variable => variable.name === name)
  return { ok: true, value: solved?.value ?? typed.value }
}

export const addVariable = (doc: Doc, name: string, formula: string) => {
  if (checkName(doc.variables, name) === undefined)
    changeIfSolved(doc, draft => {
      draft.variables.push({ name, formula, value: 0 })
    })
}

export const setVariable = (doc: Doc, name: string, formula: string) => {
  if (doc.variables.some(variable => variable.name === name))
    changeIfSolved(doc, draft => {
      draft.variables = replaceFormula(draft, name, formula)
    })
}

export const renameVariable = (doc: Doc, name: string, newName: string) => {
  if (!doc.variables.some(variable => variable.name === name)) return
  if (checkName(doc.variables, newName) !== undefined) return
  mapFormulas(doc, text => renameInFormula(text, name, newName))
  for (const variable of doc.variables)
    if (variable.name === name) variable.name = newName
}

// The formulas using it then fail, so keep their numbers: nothing moves.
export const deleteVariable = (doc: Doc, name: string) => {
  doc.variables = doc.variables.filter(variable => variable.name !== name)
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

/** Adds the pasted variables whose names are free; one whose formula no longer works keeps its number. */
export const pasteVariables = (doc: Doc, pasted: readonly Variable[]) => {
  doc.variables.push(
    ...pasted.filter(
      ({ name }) => checkName(doc.variables, name) === undefined,
    ),
  )
}
