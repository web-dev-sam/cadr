import { describe, expect, it } from 'vitest'

import {
  addDocument,
  readDocumentList,
  removeDocument,
  renameDocument,
} from '../documentList'
import type { DocumentList } from '../documentList'

const threeDocuments: DocumentList = {
  openId: 'b',
  documents: [
    { id: 'a', name: 'Case' },
    { id: 'b', name: 'Lid' },
    { id: 'c', name: 'Bracket' },
  ],
}

describe('reading the saved list', () => {
  it('reads back what was saved', () => {
    const text = JSON.stringify(threeDocuments)
    expect(readDocumentList(text)).toEqual(threeDocuments)
  })

  it('refuses a list without its open document, or with an id twice', () => {
    const stray = { ...threeDocuments, openId: 'gone' }
    const twice = {
      openId: 'a',
      documents: [...threeDocuments.documents, { id: 'a', name: 'Again' }],
    }
    expect(readDocumentList(JSON.stringify(stray))).toBeUndefined()
    expect(readDocumentList(JSON.stringify(twice))).toBeUndefined()
    expect(readDocumentList('not json')).toBeUndefined()
  })
})

describe('adding and naming', () => {
  it('opens a new document and numbers a name already taken', () => {
    const first = addDocument(threeDocuments, 'd', 'Untitled')
    const second = addDocument(first, 'e', 'Untitled')
    const third = addDocument(second, 'f', 'Untitled')
    expect(third.openId).toBe('f')
    expect(third.documents.slice(3).map(entry => entry.name)).toEqual([
      'Untitled',
      'Untitled 2',
      'Untitled 3',
    ])
  })

  it('keeps the old name when the new one is blank', () => {
    const renamed = renameDocument(threeDocuments, 'a', '  Pi case ')
    expect(renamed.documents[0]?.name).toBe('Pi case')
    expect(renameDocument(renamed, 'a', '   ')).toEqual(renamed)
  })
})

describe('removing', () => {
  it('opens the next document when the open one goes, the one before at the end', () => {
    const middle = removeDocument(threeDocuments, 'b')
    expect(middle.openId).toBe('c')
    const last = removeDocument({ ...threeDocuments, openId: 'c' }, 'c')
    expect(last.openId).toBe('b')
  })

  it('keeps the open document when another goes, and never removes the last one', () => {
    expect(removeDocument(threeDocuments, 'a')).toMatchObject({
      openId: 'b',
      documents: [{ id: 'b' }, { id: 'c' }],
    })
    const alone: DocumentList = {
      openId: 'a',
      documents: [{ id: 'a', name: 'Case' }],
    }
    expect(removeDocument(alone, 'a')).toEqual(alone)
  })
})
