import { describe, expect, it } from 'vitest'

import { applyCommand, copyLayers, renewIds } from '../../commands'
import type { Command } from '../../commands'
import { runCommand, startHistory, undoCommand } from '../../history'
import { createTestDocument } from '../../tests/testDocument'
import type { Doc } from '../../types'
import { checkVariable } from '../variables'

const runAll = (doc: Doc, ...commands: Command[]) =>
  commands.reduce(applyCommand, doc)

const readFormulas = (doc: Doc, id: string) => {
  const layer = doc.nodes[id]
  return layer?.kind === 'shape' ? layer.formulas : undefined
}

const setVariable = (name: string, formula: string): Command => ({
  type: 'setVariable',
  payload: { name, formula },
})

/** A box as wide as `model_width` and a peg near its right edge. */
const createModel = () =>
  runAll(
    createTestDocument(),
    { type: 'addVariable', payload: { name: 'model_width', formula: '80' } },
    { type: 'addVariable', payload: { name: 'wall', formula: '2' } },
    {
      type: 'setFormula',
      payload: { id: 'large-box', field: 'width', text: '$model_width' },
    },
    {
      type: 'setFormula',
      payload: { id: 'large-box', field: 'depth', text: '$model_width / 2' },
    },
    {
      type: 'setFormula',
      payload: { id: 'peg', field: 'x', text: '$model_width/2 - $wall - 5' },
    },
  )

describe('variables', () => {
  it('keeps the formulas typed into shape fields beside their results', () => {
    const doc = createModel()
    expect(doc.nodes['large-box']).toMatchObject({
      size: [80, 40, 30],
      formulas: { width: '$model_width', depth: '$model_width / 2' },
    })
    expect(doc.nodes.peg).toMatchObject({ anchor: [33, -35, 12] })
  })

  it('reshapes every shape using a variable in one undo step', () => {
    const before = startHistory(createModel())
    const after = runCommand(before, setVariable('model_width', '100'))
    expect(after.present.nodes['large-box']).toMatchObject({
      size: [100, 50, 30],
    })
    expect(after.present.nodes.peg).toMatchObject({ anchor: [43, -35, 12] })
    expect(undoCommand(after).present).toEqual(before.present)
  })

  it('works out a variable from others, and refuses a loop or an unknown name', () => {
    const doc = runAll(
      createModel(),
      {
        type: 'addVariable',
        payload: { name: 'inner', formula: '$model_width - 2*$wall' },
      },
      setVariable('wall', '3'),
    )
    expect(doc.variables.find(({ name }) => name === 'inner')?.value).toBe(74)
    expect(checkVariable(doc, 'model_width', '$inner + 1')).toEqual({
      ok: false,
      reason: 'Loop: $model_width → $inner → $model_width',
    })
    expect(applyCommand(doc, setVariable('model_width', '$inner'))).toEqual(doc)
    expect(checkVariable(doc, 'wall', '$wal')).toMatchObject({ ok: false })
  })

  it('rewrites formulas on a rename, and turns them into numbers on a delete', () => {
    const renamed = applyCommand(createModel(), {
      type: 'renameVariable',
      payload: { name: 'model_width', newName: 'width' },
    })
    expect(renamed.nodes.peg).toMatchObject({
      formulas: { x: '$width/2 - $wall - 5' },
    })
    const deleted = applyCommand(renamed, {
      type: 'deleteVariable',
      payload: { name: 'wall' },
    })
    expect(deleted.variables.map(({ name }) => name)).toEqual(['width'])
    expect(deleted.nodes.peg).toMatchObject({ anchor: [33, -35, 12] })
    expect(readFormulas(deleted, 'peg')).toEqual({})
  })
})

describe('direct edits', () => {
  it('replace the formula of the field they set, and only that one', () => {
    const doc = runAll(
      createModel(),
      { type: 'setSize', payload: { id: 'large-box', axis: 0, value: 90 } },
      { type: 'move', payload: { ids: ['peg'], offset: [0, 5, 0] } },
    )
    expect(readFormulas(doc, 'large-box')).toEqual({
      depth: '$model_width / 2',
    })
    expect(readFormulas(doc, 'peg')).toEqual({
      x: '$model_width/2 - $wall - 5',
    })
    const moved = applyCommand(doc, {
      type: 'move',
      payload: { ids: ['peg'], offset: [1, 0, 0] },
    })
    expect(readFormulas(moved, 'peg')).toEqual({})
  })
})

it('pastes shapes with their formulas and the variables they use', () => {
  const model = createModel()
  let count = 0
  const clip = renewIds(
    copyLayers(model, ['peg']),
    () => `copy-${(count += 1)}`,
  )
  const doc = applyCommand(createTestDocument(), {
    type: 'paste',
    payload: { clip, parent: undefined },
  })
  expect(doc.variables.map(({ name }) => name)).toEqual(['model_width', 'wall'])
  expect(
    applyCommand(doc, setVariable('wall', '4')).nodes['copy-1'],
  ).toMatchObject({ anchor: [31, -35, 12] })
})
