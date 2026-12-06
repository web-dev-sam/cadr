import { computed, shallowRef, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

/** The variable names matching the `$name` being typed before the caret: those starting with it first, then those containing it. */
export const useSuggestions = (
  input: MaybeRefOrGetter<HTMLInputElement | null>,
  names: MaybeRefOrGetter<readonly string[]>,
) => {
  const typed = shallowRef<string>()
  const chosen = shallowRef(0)

  const suggestions = computed(() => {
    if (typed.value === undefined) return []
    const start = typed.value.toLowerCase()
    const all = toValue(names)
    const starting = all.filter(name => name.toLowerCase().startsWith(start))
    const containing = all.filter(
      name =>
        !name.toLowerCase().startsWith(start) &&
        name.toLowerCase().includes(start),
    )
    const found = [...starting, ...containing]
    return found.length === 1 && found[0] === typed.value ? [] : found
  })

  function readBeforeCaret() {
    const element = toValue(input)
    if (element === null) return undefined
    const caret = element.selectionStart ?? element.value.length
    return { element, caret, before: element.value.slice(0, caret) }
  }

  function readTyped() {
    typed.value = /\$(\w*)$/.exec(readBeforeCaret()?.before ?? '')?.[1]
    chosen.value = 0
  }

  function close() {
    typed.value = undefined
  }

  function moveChoice(step: 1 | -1) {
    const count = suggestions.value.length
    chosen.value = (chosen.value + step + count) % count
  }

  function pick(name = suggestions.value[chosen.value]) {
    const typing = readBeforeCaret()
    if (typing === undefined || name === undefined || typed.value === undefined)
      return
    const { element, caret, before } = typing
    const start = before.length - typed.value.length
    element.value = `${before.slice(0, start)}${name}${element.value.slice(caret)}`
    element.setSelectionRange(start + name.length, start + name.length)
    close()
  }

  return { suggestions, chosen, readTyped, close, moveChoice, pick }
}
