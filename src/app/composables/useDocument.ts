import { computed, shallowRef, watch } from 'vue'

import { useLocalStorage } from '@vueuse/core'

import type { Command } from '../../document/commands'
import {
  redoCommand,
  runCommand,
  startHistory,
  undoCommand,
} from '../../document/history'
import { readDocument } from '../../document/storage'
import { createTestDocument } from '../../document/testDocument'
import type { Doc } from '../../document/types'

/** The document and its undo history; every change is a command, and the latest state stays saved in the browser. */
export const useDocument = () => {
  const saved = useLocalStorage<Doc>('cadr.document', createTestDocument(), {
    shallow: true,
    serializer: {
      read: text => readDocument(text) ?? createTestDocument(),
      write: doc => JSON.stringify(doc),
    },
  })
  const history = shallowRef(startHistory(saved.value))

  watch(
    () => history.value.present,
    doc => {
      saved.value = doc
    },
  )

  return {
    doc: computed(() => history.value.present),
    run: (command: Command) => {
      history.value = runCommand(history.value, command)
    },
    undo: () => {
      history.value = undoCommand(history.value)
    },
    redo: () => {
      history.value = redoCommand(history.value)
    },
  }
}
