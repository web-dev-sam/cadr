import { computed, shallowRef, watch } from 'vue'

import { useLocalStorage } from '@vueuse/core'

import { applyCommand } from '../../document/commands'
import type { Command } from '../../document/commands'
import {
  redoCommand,
  runCommand,
  startHistory,
  undoCommand,
} from '../../document/history'
import { createStartDocument } from '../../document/startDocument'
import { readDocument } from '../../document/storage'
import type { Doc } from '../../document/types'

/** The document and its undo history; every change is a command, and the latest state stays saved in the browser. */
export const useDocument = () => {
  const saved = useLocalStorage<Doc>('cadr.document', createStartDocument(), {
    shallow: true,
    serializer: {
      read: text => readDocument(text) ?? createStartDocument(),
      write: doc => JSON.stringify(doc),
    },
  })
  const history = shallowRef(startHistory(saved.value))
  const preview = shallowRef<Doc>()

  watch(
    () => history.value.present,
    doc => {
      saved.value = doc
    },
  )

  // A preview shows a command while a value is dragged; only the one run on release is kept.
  return {
    doc: computed(() => preview.value ?? history.value.present),
    run: (command: Command) => {
      preview.value = undefined
      history.value = runCommand(history.value, command)
    },
    previewCommand: (command: Command | undefined) => {
      preview.value =
        command === undefined
          ? undefined
          : applyCommand(history.value.present, command)
    },
    undo: () => {
      preview.value = undefined
      history.value = undoCommand(history.value)
    },
    redo: () => {
      preview.value = undefined
      history.value = redoCommand(history.value)
    },
  }
}
