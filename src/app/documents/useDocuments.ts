import { computed, shallowRef, watch } from 'vue'

import { useLocalStorage, useTitle } from '@vueuse/core'

import { applyCommand } from '../../document/commands'
import type { Command } from '../../document/commands'
import {
  redoCommand,
  runCommand,
  startHistory,
  undoCommand,
} from '../../document/history'
import type { History } from '../../document/history'
import {
  addDocument,
  openDocument,
  readDocumentList,
  removeDocument,
  renameDocument,
} from '../../document/list/documentList'
import type { DocumentList } from '../../document/list/documentList'
import { writeExportFile } from '../../document/list/exportFile'
import type { NamedDocument } from '../../document/list/exportFile'
import { createStartDocument } from '../../document/startDocument'
import { readDocument } from '../../document/storage'
import type { Doc, Id } from '../../document/types'
import { saveFile } from '../saveFile'

const listKey = 'cadr.documents'
const firstKey = 'cadr.document'
const nameKey = (id: Id) => `cadr.document.${id}`

const loadDocument = (id: Id) =>
  readDocument(localStorage.getItem(nameKey(id)) ?? '') ?? createStartDocument()

const saveDocument = (id: Id, doc: Doc) => {
  localStorage.setItem(nameKey(id), JSON.stringify(doc))
}

// The one document saved before there were several becomes the first of the list.
const startList = (): DocumentList => {
  const id = crypto.randomUUID()
  const first = localStorage.getItem(firstKey)
  if (first !== null) {
    localStorage.setItem(nameKey(id), first)
    localStorage.removeItem(firstKey)
  }
  return { openId: id, documents: [{ id, name: 'Untitled' }] }
}

/** Every document saved in the browser, and the open one; each keeps its undo history until a reload. */
export const useDocuments = () => {
  const stored =
    readDocumentList(localStorage.getItem(listKey) ?? '') ?? startList()
  // Another tab opening a document must not switch this one.
  const list = useLocalStorage<DocumentList>(listKey, stored, {
    shallow: true,
    listenToStorageChanges: false,
    serializer: {
      read: text => readDocumentList(text) ?? stored,
      write: saved => JSON.stringify(saved),
    },
  })
  const histories = new Map<Id, History>()
  const history = shallowRef(startHistory(loadDocument(list.value.openId)))
  const preview = shallowRef<Doc>()
  const openName = computed(
    () =>
      list.value.documents.find(entry => entry.id === list.value.openId)
        ?.name ?? '',
  )
  useTitle(() => `${openName.value} – cadr`)

  watch(
    () => history.value.present,
    doc => saveDocument(list.value.openId, doc),
  )

  function changeList(next: DocumentList) {
    const { openId } = list.value
    if (next.openId !== openId) {
      histories.set(openId, history.value)
      preview.value = undefined
      history.value =
        histories.get(next.openId) ?? startHistory(loadDocument(next.openId))
    }
    list.value = next
  }

  function addAndOpen(name: string, doc: Doc) {
    const id = crypto.randomUUID()
    saveDocument(id, doc)
    changeList(addDocument(list.value, id, name))
  }

  function createDocument() {
    addAndOpen('Untitled', createStartDocument())
  }

  function exportAll() {
    const { openId, documents } = list.value
    const named = documents.map(({ id, name }) => ({
      name,
      doc: id === openId ? history.value.present : loadDocument(id),
    }))
    const text = writeExportFile(named)
    const day = new Date().toISOString().slice(0, 10)
    const bytes = new TextEncoder().encode(text)
    saveFile(bytes, `cadr documents ${day}.json`, 'application/json')
  }

  // Imported documents join the list beside the ones here, never over them; the first one opens.
  function importAll(imported: readonly NamedDocument[]) {
    let next = list.value
    const ids = imported.map(({ name, doc }) => {
      const id = crypto.randomUUID()
      saveDocument(id, doc)
      next = addDocument(next, id, name)
      return id
    })
    changeList(openDocument(next, ids[0] ?? next.openId))
  }

  // A preview shows a command while a value is dragged; only the one run on release is kept.
  return {
    doc: computed(() => preview.value ?? history.value.present),
    entries: computed(() => list.value.documents),
    openId: computed(() => list.value.openId),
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
    open: (id: Id) => changeList(openDocument(list.value, id)),
    create: createDocument,
    copy: () => addAndOpen(`${openName.value} copy`, history.value.present),
    exportAll,
    importAll,
    rename: (name: string) =>
      changeList(renameDocument(list.value, list.value.openId, name)),
    remove: (id: Id) => {
      if (list.value.documents.length === 1) createDocument()
      changeList(removeDocument(list.value, id))
      histories.delete(id)
      localStorage.removeItem(nameKey(id))
    },
  }
}
