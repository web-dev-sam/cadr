import { describe, expect, it } from 'vitest'

import { applyCommand } from '../commands'
import type { Command } from '../commands'
import { readDocument } from '../storage'
import { createTestDocument } from '../testDocument'

const runAll = (...commands: Command[]) =>
  commands.reduce(applyCommand, createTestDocument())

const groupSmallParts: Command = {
  type: 'group',
  payload: { ids: ['peg', 'small-box'], groupId: 'base' },
}

describe('group and ungroup', () => {
  it('puts the group where the first layer was, keeping tree order', () => {
    const doc = runAll(groupSmallParts)
    expect(doc.root).toEqual(['large-box', 'tall-box', 'base'])
    expect(doc.nodes.base).toMatchObject({
      name: 'Group 1',
      children: ['small-box', 'peg'],
    })
  })

  it('puts the children back in the group’s place', () => {
    const doc = runAll(
      { type: 'group', payload: { ids: ['tall-box'], groupId: 'tower' } },
      { type: 'ungroup', payload: { ids: ['tower'] } },
    )
    expect(doc.root).toEqual(['large-box', 'tall-box', 'small-box', 'peg'])
    expect(doc.nodes.tower).toBeUndefined()
  })
})

describe('reorder', () => {
  it('drops a layer before, after or inside another', () => {
    const doc = runAll(
      groupSmallParts,
      {
        type: 'reorder',
        payload: { ids: ['tall-box'], target: 'large-box', place: 'before' },
      },
      {
        type: 'reorder',
        payload: { ids: ['large-box'], target: 'base', place: 'inside' },
      },
    )
    expect(doc.root).toEqual(['tall-box', 'base'])
    expect(doc.nodes.base).toMatchObject({
      children: ['large-box', 'small-box', 'peg'],
    })
  })

  it('refuses to drop a group into itself', () => {
    const grouped = runAll(groupSmallParts)
    const doc = applyCommand(grouped, {
      type: 'reorder',
      payload: { ids: ['base'], target: 'peg', place: 'after' },
    })
    expect(doc).toEqual(grouped)
  })
})

it('moves every shape inside a moved group', () => {
  const doc = runAll(groupSmallParts, {
    type: 'move',
    payload: { ids: ['base', 'peg'], offset: [10, 0, 0.1] },
  })
  expect(doc.nodes.peg).toMatchObject({ position: [-66, -36, 12.1] })
  expect(doc.nodes['small-box']).toMatchObject({ position: [-85, -47.5, 0.1] })
})

it('deletes a group with everything inside it', () => {
  const doc = runAll(groupSmallParts, {
    type: 'delete',
    payload: { ids: ['base'] },
  })
  expect(Object.keys(doc.nodes)).toEqual(['large-box', 'tall-box'])
  expect(doc.root).toEqual(['large-box', 'tall-box'])
})

it('reads back a saved document and rejects a broken tree', () => {
  const saved = runAll(groupSmallParts)
  expect(readDocument(JSON.stringify(saved))).toEqual(saved)
  const looped = structuredClone(saved)
  looped.root = ['large-box', 'tall-box']
  looped.nodes.peg = {
    id: 'peg',
    kind: 'group',
    name: 'Loop',
    hidden: false,
    children: ['base'],
  }
  expect(readDocument(JSON.stringify(looped))).toBeUndefined()
})
