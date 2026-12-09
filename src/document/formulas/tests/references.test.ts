import { describe, expect, it } from 'vitest'

import { applyCommand, copyLayers, renewIds } from '../../commands'
import type { Command } from '../../commands'
import { readDocument } from '../../storage'
import { createTestDocument } from '../../tests/testDocument'
import type { Doc, FormulaField } from '../../types'
import { checkFormula } from '../shapeFormulas'

const runAll = (doc: Doc, ...commands: Command[]) =>
  commands.reduce(applyCommand, doc)

const setFormula = (
  id: string,
  field: FormulaField,
  text: string,
): Command => ({
  type: 'setFormula',
  payload: { id, field, text },
})

const readShape = (doc: Doc, id: string) => {
  const layer = doc.nodes[id]
  return layer?.kind === 'shape' ? layer : undefined
}

/** The peg standing 2 mm above the large box, at its right edge. */
const createStack = () =>
  runAll(
    createTestDocument(),
    setFormula('peg', 'z', 'Large_box.top + 2'),
    setFormula('peg', 'x', 'Large_box.right'),
  )

describe('a field using another layer', () => {
  it('follows that layer when it moves or changes size', () => {
    const doc = createStack()
    expect(readShape(doc, 'peg')?.anchor).toEqual([40, -35, 32])
    const changed = runAll(
      doc,
      { type: 'setSize', payload: { id: 'large-box', axis: 2, value: 40 } },
      { type: 'move', payload: { ids: ['large-box'], offset: [5, 0, 5] } },
    )
    expect(readShape(changed, 'peg')?.anchor).toEqual([45, -35, 47])
  })

  it('reads a group by the box round what it prints', () => {
    const doc = runAll(
      createTestDocument(),
      {
        type: 'group',
        payload: { ids: ['peg', 'small-box'], groupId: 'base' },
      },
      setFormula('tall-box', 'x', 'Group_1.left - 5'),
    )
    expect(readShape(doc, 'tall-box')?.anchor[0]).toBe(-100)
  })

  it('may use another field of its own shape, but not itself', () => {
    const doc = applyCommand(
      createTestDocument(),
      setFormula('large-box', 'depth', 'Large_box.width / 2'),
    )
    expect(readShape(doc, 'large-box')?.size).toEqual([80, 40, 30])
    expect(
      checkFormula(doc, 'large-box', 'width', 'Large_box.width + 1'),
    ).toEqual({ ok: false, reason: 'Loop: Large_box.width → Large_box.width' })
  })

  it('refuses a loop through other layers, changing nothing', () => {
    const doc = createStack()
    expect(checkFormula(doc, 'large-box', 'height', 'Peg.z')).toEqual({
      ok: false,
      reason: 'Loop: Large_box.height → Peg.z → Large_box.height',
    })
    expect(
      applyCommand(doc, setFormula('large-box', 'height', 'Peg.z')),
    ).toEqual(doc)
  })

  it('says which layer or field it cannot find', () => {
    const doc = createStack()
    expect(checkFormula(doc, 'peg', 'y', 'Lid.y')).toEqual({
      ok: false,
      reason: 'There is no layer Lid',
    })
    expect(checkFormula(doc, 'peg', 'y', 'Large_box.radius')).toEqual({
      ok: false,
      reason: 'Large_box has no radius',
    })
  })
})

describe('layer names', () => {
  it('rewrite the formulas using a renamed layer, and refuse one a formula could not read or another layer has', () => {
    const rename = (name: string): Command => ({
      type: 'rename',
      payload: { id: 'large-box', name },
    })
    const doc = applyCommand(createStack(), rename('Base'))
    expect(readShape(doc, 'peg')?.formulas).toEqual({
      z: 'Base.top + 2',
      x: 'Base.right',
    })
    expect(applyCommand(doc, rename('Large box'))).toEqual(doc)
    expect(applyCommand(doc, rename('Peg'))).toEqual(doc)
  })

  it('turn into numbers the formulas using a deleted layer', () => {
    const doc = applyCommand(createStack(), {
      type: 'delete',
      payload: { ids: ['large-box'] },
    })
    expect(readShape(doc, 'peg')).toMatchObject({
      anchor: [40, -35, 32],
      formulas: {},
    })
  })

  it('have copies pasted together use each other', () => {
    const doc = createStack()
    let count = 0
    const clip = renewIds(
      copyLayers(doc, ['large-box', 'peg']),
      () => `copy-${(count += 1)}`,
    )
    const pasted = runAll(
      doc,
      { type: 'paste', payload: { clip, parent: undefined } },
      { type: 'move', payload: { ids: ['copy-1'], offset: [0, 0, 10] } },
    )
    expect(readShape(pasted, 'copy-2')).toMatchObject({
      name: 'Peg_1',
      anchor: [40, -35, 42],
      formulas: { z: 'Large_box_1.top + 2' },
    })
    expect(readShape(pasted, 'peg')?.anchor).toEqual([40, -35, 32])
  })

  it('saved with spaces or marks are read as names a formula can use, each its own', () => {
    const saved = structuredClone(createTestDocument())
    const names = ['USB 2.0', 'USB 2.0', '3D part', 'Peg']
    Object.values(saved.nodes).forEach((layer, index) => {
      layer.name = names[index] ?? ''
    })
    const doc = readDocument(JSON.stringify(saved))
    expect(Object.values(doc?.nodes ?? {}).map(({ name }) => name)).toEqual([
      'USB_2_0',
      'USB_2_0_1',
      'Layer_3D_part',
      'Peg',
    ])
  })
})

describe('a variable using a layer', () => {
  it('follows the layer, and so do the fields using the variable', () => {
    const doc = runAll(
      createTestDocument(),
      {
        type: 'addVariable',
        payload: { name: 'gap', formula: 'Large_box.width / 4' },
      },
      setFormula('tall-box', 'x', '$gap'),
      { type: 'setSize', payload: { id: 'large-box', axis: 0, value: 100 } },
    )
    expect(doc.variables).toEqual([
      { name: 'gap', formula: 'Large_box.width / 4', value: 25 },
    ])
    expect(readShape(doc, 'tall-box')?.anchor[0]).toBe(25)
    expect(checkFormula(doc, 'large-box', 'width', '$gap')).toEqual({
      ok: false,
      reason: 'Loop: $gap → Large_box.width → $gap',
    })
  })
})
