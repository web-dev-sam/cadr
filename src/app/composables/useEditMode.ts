import { computed, readonly, shallowRef } from 'vue'

import { onKeyStroke, useLocalStorage } from '@vueuse/core'

export type Mode = 'view' | 'edit' | 'move'

type EditActions = {
  startMove: () => boolean
  cancelMove: () => void
  focusAll: () => void
}

/** View or edit mode survives a reload, a move does not. Esc steps back: move, edit, view, show all. */
export const useEditMode = ({
  startMove,
  cancelMove,
  focusAll,
}: EditActions) => {
  const savedMode = useLocalStorage<string>('cadr.mode', 'view')
  const isMoving = shallowRef(false)
  const hasFocusedShape = shallowRef(false)
  const mode = computed<Mode>(() => {
    if (isMoving.value) return 'move'
    return savedMode.value === 'edit' ? 'edit' : 'view'
  })

  function chooseMode(next: 'view' | 'edit') {
    if (isMoving.value) cancelMove()
    isMoving.value = false
    savedMode.value = next
  }

  function startMoving() {
    if (mode.value === 'edit' && startMove()) isMoving.value = true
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
    mode,
    hasFocusedShape: readonly(hasFocusedShape),
    chooseMode,
    startMoving,
    recordFocus: (isShape: boolean) => {
      hasFocusedShape.value = isShape
    },
    recordPlace: () => {
      isMoving.value = false
    },
  }
}
