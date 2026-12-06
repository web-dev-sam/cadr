import { readonly, shallowRef } from 'vue'

import { onKeyStroke } from '@vueuse/core'

export type Mode = 'view' | 'edit' | 'move'

type EditActions = {
  startMove: () => boolean
  cancelMove: () => void
  focusAll: () => void
}

/**
 * View mode only looks; edit mode lets the focused shape be moved. Placing a shape returns to edit
 * mode. Escape steps back: from moving to edit, from edit to view, and in view shows everything.
 */
export const useEditMode = ({
  startMove,
  cancelMove,
  focusAll,
}: EditActions) => {
  const mode = shallowRef<Mode>('view')
  const hasFocusedShape = shallowRef(false)

  function chooseMode(next: 'view' | 'edit') {
    if (mode.value === 'move') cancelMove()
    mode.value = next
  }

  function startMoving() {
    if (mode.value === 'edit' && startMove()) mode.value = 'move'
  }

  function stepBack() {
    if (mode.value === 'move') chooseMode('edit')
    else if (mode.value === 'edit') chooseMode('view')
    else focusAll()
  }

  const keyActions: Record<string, () => void> = {
    e: () => chooseMode(mode.value === 'view' ? 'edit' : 'view'),
    m: startMoving,
    escape: stepBack,
  }

  onKeyStroke(event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const action = keyActions[event.key.toLowerCase()]
    if (action === undefined) return
    event.preventDefault()
    action()
  })

  return {
    mode: readonly(mode),
    hasFocusedShape: readonly(hasFocusedShape),
    chooseMode,
    startMoving,
    recordFocus: (isShape: boolean) => {
      hasFocusedShape.value = isShape
    },
    recordPlace: () => {
      mode.value = 'edit'
    },
  }
}
