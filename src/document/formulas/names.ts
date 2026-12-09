import type { Doc, Id, Layer, Variable } from '../types'

const namePattern = /^[A-Za-z]\w*$/
const nameRule = 'Start with a letter; then letters, digits or _'

export const checkName = (variables: readonly Variable[], name: string) => {
  if (!namePattern.test(name)) return nameRule
  if (variables.some(variable => variable.name === name))
    return `$${name} already exists`
  return undefined
}

/** Why layer `id` cannot be called `name`, if it cannot: formulas find a layer by its name. */
export const checkLayerName = (doc: Doc, name: string, id?: Id) => {
  if (!namePattern.test(name)) return nameRule
  const isTaken = Object.values(doc.nodes).some(
    layer => layer.id !== id && layer.name === name,
  )
  return isTaken ? `${name} already exists` : undefined
}

export const nameVariable = (variables: readonly Variable[]) => {
  let number = 1
  while (checkName(variables, `variable_${number}`) !== undefined) number += 1
  return `variable_${number}`
}

const nameFree = (taken: ReadonlySet<string>, base: string, first: number) => {
  let number = first
  while (taken.has(`${base}_${number}`)) number += 1
  return `${base}_${number}`
}

export const nameNext = (doc: Doc, base: string, first = 1) =>
  nameFree(
    new Set(Object.values(doc.nodes).map(layer => layer.name)),
    base,
    first,
  )

export const nameCopy = (taken: ReadonlySet<string>, name: string) => {
  const [, base = name, number = '0'] = /^(.*\D)_(\d+)$/.exec(name) ?? []
  return nameFree(taken, base, Number(number) + 1)
}

// Older documents have names like `USB 2.0`, which no formula could read.
export const normalizeLayerNames = (layers: readonly Layer[]) => {
  const taken = new Set<string>()
  const misnamed = layers.filter(layer => {
    const isKept = namePattern.test(layer.name) && !taken.has(layer.name)
    if (isKept) taken.add(layer.name)
    return !isKept
  })
  for (const layer of misnamed) {
    const joined = layer.name.replace(/\W+/g, '_').replace(/^_+|_+$/g, '')
    const base = namePattern.test(joined)
      ? joined
      : `Layer_${joined}`.replace(/_$/, '')
    layer.name = taken.has(base) ? nameFree(taken, base, 1) : base
    taken.add(layer.name)
  }
}
