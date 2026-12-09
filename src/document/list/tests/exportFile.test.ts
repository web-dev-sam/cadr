import { describe, expect, it } from 'vitest'

import { createStartDocument } from '../../startDocument'
import { readExportFile, writeExportFile } from '../exportFile'

const exported = [
  { name: 'Case', doc: createStartDocument() },
  { name: 'Lid', doc: { nodes: {}, root: [], variables: [] } },
]

describe('the export file', () => {
  it('reads back every document with its name', () => {
    expect(readExportFile(writeExportFile(exported))).toEqual(exported)
  })

  it('refuses the whole file when one document is broken, or the file is from another version', () => {
    const file = JSON.parse(writeExportFile(exported))
    const broken = { ...file, documents: [...file.documents, { name: 'X' }] }
    const newer = { ...file, version: 2 }
    expect(readExportFile(JSON.stringify(broken))).toBeUndefined()
    expect(readExportFile(JSON.stringify(newer))).toBeUndefined()
    expect(readExportFile('not json')).toBeUndefined()
  })
})
