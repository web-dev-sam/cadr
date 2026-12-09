import { isRecord, readParsedDocument } from '../storage'
import type { Doc } from '../types'

export type NamedDocument = { name: string; doc: Doc }

const format = 'cadr documents'
const version = 1

export const writeExportFile = (documents: readonly NamedDocument[]) =>
  JSON.stringify({ format, version, documents }, null, 2)

const readNamedDocument = (value: unknown): NamedDocument | undefined => {
  if (!isRecord(value) || typeof value.name !== 'string') return undefined
  const doc = readParsedDocument(value.doc)
  const name = value.name.trim() || 'Untitled'
  return doc === undefined ? undefined : { name, doc }
}

/** The documents of an export file, or undefined when any of them can't be read: a file imports whole or not at all. */
export const readExportFile = (text: string): NamedDocument[] | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isRecord(parsed) || parsed.format !== format) return undefined
  const { version: saved, documents } = parsed
  if (saved !== version || !Array.isArray(documents)) return undefined
  if (documents.length === 0) return undefined
  const read = documents.map(readNamedDocument)
  return read.every(entry => entry !== undefined) ? read : undefined
}
