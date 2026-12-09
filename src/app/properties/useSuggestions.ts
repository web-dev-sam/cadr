import { computed, shallowRef, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { listLayerFields } from '../../document/formulas/layerFields'
import type { Doc } from '../../document/types'

/** What a field offers while typing: variables after `$`, layers by name, and a layer's fields after `Name.`. */
export type Words = {
  variables: readonly string[]
  layers: readonly string[]
  listFields: (layer: string) => readonly string[]
}

type Typing = {
  typed: string
  options: readonly string[]
  /** Shown before each option: `$` before a variable. */
  mark: string
  /** Put after the option picked: `.` after a layer, so its fields come next. */
  after: string
}

export const listWords = (doc: Doc): Words => ({
  variables: doc.variables.map(({ name }) => name),
  layers: Object.values(doc.nodes).map(layer => layer.name),
  listFields: name => {
    const layer = Object.values(doc.nodes).find(node => node.name === name)
    return layer === undefined ? [] : listLayerFields(layer)
  },
})

const readTyping = (before: string, words: Words): Typing | undefined => {
  const variable = /\$(\w*)$/.exec(before)
  if (variable !== null)
    return {
      typed: variable[1] ?? '',
      options: words.variables,
      mark: '$',
      after: '',
    }
  const field = /(?<![\w$.])([A-Za-z]\w*)\.(\w*)$/.exec(before)
  if (field !== null)
    return {
      typed: field[2] ?? '',
      options: words.listFields(field[1] ?? ''),
      mark: '',
      after: '',
    }
  const layer = /(?<![\w$.])[A-Za-z]\w*$/.exec(before)
  if (layer === null) return undefined
  return { typed: layer[0], options: words.layers, mark: '', after: '.' }
}

/** The words matching what is being typed before the caret: those starting with it first, then those containing it. */
export const useSuggestions = (
  input: MaybeRefOrGetter<HTMLInputElement | null>,
  words: MaybeRefOrGetter<Words>,
) => {
  const typing = shallowRef<Typing>()
  const chosen = shallowRef(0)

  const suggestions = computed(() => {
    if (typing.value === undefined) return []
    const { typed, options } = typing.value
    const start = typed.toLowerCase()
    const starting = options.filter(name =>
      name.toLowerCase().startsWith(start),
    )
    const containing = options.filter(
      name =>
        !name.toLowerCase().startsWith(start) &&
        name.toLowerCase().includes(start),
    )
    const found = [...starting, ...containing]
    return found.length === 1 && found[0] === typed ? [] : found
  })
  const mark = computed(() => typing.value?.mark ?? '')

  function readBeforeCaret() {
    const element = toValue(input)
    if (element === null) return undefined
    const caret = element.selectionStart ?? element.value.length
    return { element, caret, before: element.value.slice(0, caret) }
  }

  function readTyped() {
    const before = readBeforeCaret()?.before
    typing.value =
      before === undefined ? undefined : readTyping(before, toValue(words))
    chosen.value = 0
  }

  function close() {
    typing.value = undefined
  }

  function moveChoice(step: 1 | -1) {
    const count = suggestions.value.length
    chosen.value = (chosen.value + step + count) % count
  }

  function pick(name = suggestions.value[chosen.value]) {
    const caretText = readBeforeCaret()
    if (caretText === undefined || name === undefined) return
    if (typing.value === undefined) return
    const { element, caret, before } = caretText
    const { typed, after } = typing.value
    const start = before.length - typed.length
    const picked = `${name}${after}`
    element.value = `${before.slice(0, start)}${picked}${element.value.slice(caret)}`
    element.setSelectionRange(start + picked.length, start + picked.length)
    if (after === '') close()
    else readTyped()
  }

  return { suggestions, mark, chosen, readTyped, close, moveChoice, pick }
}
