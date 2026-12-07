import type { Id } from '../types'

export type DocumentEntry = { id: Id; name: string }

/** The documents kept in the browser, in the order they were made, and the one open. */
export type DocumentList = { openId: Id; documents: DocumentEntry[] }

const isEntry = (value: unknown): value is DocumentEntry =>
  typeof value === 'object' &&
  value !== null &&
  'id' in value &&
  'name' in value &&
  typeof value.id === 'string' &&
  typeof value.name === 'string'

export const readDocumentList = (text: string): DocumentList | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null) return undefined
  if (!('openId' in parsed) || !('documents' in parsed)) return undefined
  const { openId, documents } = parsed
  if (!Array.isArray(documents) || !documents.every(isEntry)) return undefined
  const ids = new Set(documents.map(entry => entry.id))
  if (typeof openId !== 'string' || !ids.has(openId)) return undefined
  return ids.size === documents.length ? { openId, documents } : undefined
}

/** A new name is numbered on from 2 while another document has it: "Untitled", "Untitled 2". */
const nameFree = (list: DocumentList, name: string) => {
  const names = new Set(list.documents.map(entry => entry.name))
  let number = 2
  let free = name
  while (names.has(free)) {
    free = `${name} ${number}`
    number += 1
  }
  return free
}

export const addDocument = (
  list: DocumentList,
  id: Id,
  name: string,
): DocumentList => ({
  openId: id,
  documents: [...list.documents, { id, name: nameFree(list, name) }],
})

export const openDocument = (list: DocumentList, id: Id): DocumentList =>
  list.documents.some(entry => entry.id === id) ? { ...list, openId: id } : list

export const renameDocument = (
  list: DocumentList,
  id: Id,
  name: string,
): DocumentList => {
  const trimmed = name.trim()
  if (trimmed === '') return list
  const documents = list.documents.map(entry =>
    entry.id === id ? { id, name: trimmed } : entry,
  )
  return { ...list, documents }
}

/** Removing the open document opens the one after it, or before it at the end; the last document stays. */
export const removeDocument = (list: DocumentList, id: Id): DocumentList => {
  const index = list.documents.findIndex(entry => entry.id === id)
  if (index === -1 || list.documents.length === 1) return list
  const documents = list.documents.filter(entry => entry.id !== id)
  if (list.openId !== id) return { ...list, documents }
  const next = documents[Math.min(index, documents.length - 1)]
  return { openId: next?.id ?? list.openId, documents }
}
