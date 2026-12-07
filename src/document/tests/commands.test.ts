import { describe, expect, it } from 'vitest'

import { applyCommand, copyLayers, renewIds } from '../commands'
import type { Command } from '../commands'
import { nameCopy } from '../properties'
import { readDocument } from '../storage'
import { createTestDocument } from '../testDocument'
import { measureBounds, measureHalfExtents } from '../tree'
import type { Layer, ShapeLayer, Vec3 } from '../types'

const listShapes = (nodes: Record<string, Layer>): ShapeLayer[] =>
  Object.values(nodes).flatMap(layer => (layer.kind === 'shape' ? [layer] : []))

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

describe('copy and paste', () => {
  const createIdCounter = () => {
    let count = 0
    return () => `copy-${(count += 1)}`
  }

  it('pastes a group at the end of its group with fresh ids, only its own name numbered', () => {
    const grouped = runAll(groupSmallParts)
    const clip = renewIds(copyLayers(grouped, ['base']), createIdCounter())
    const doc = applyCommand(grouped, {
      type: 'paste',
      payload: { clip, parent: undefined },
    })
    expect(doc.root).toEqual(['large-box', 'tall-box', 'base', 'copy-1'])
    expect(doc.nodes['copy-1']).toMatchObject({
      name: 'Group 2',
      children: ['copy-2', 'copy-3'],
    })
    expect(doc.nodes['copy-3']).toMatchObject({
      name: 'Peg',
      anchor: [-75, -35, 12],
    })
    expect(doc.nodes.base).toEqual(grouped.nodes.base)
  })

  it('pastes at the end of a group, keeping what was copied before later edits', () => {
    const grouped = runAll(groupSmallParts)
    const copied = copyLayers(grouped, ['tall-box'])
    const edited = applyCommand(grouped, {
      type: 'rename',
      payload: { id: 'tall-box', name: 'Tower' },
    })
    const doc = applyCommand(edited, {
      type: 'paste',
      payload: { clip: renewIds(copied, createIdCounter()), parent: 'base' },
    })
    expect(doc.nodes.base).toMatchObject({
      children: ['small-box', 'peg', 'copy-1'],
    })
    expect(doc.nodes['copy-1']).toMatchObject({ name: 'Tall box 1' })
  })

  it('numbers a copy on from its own name, skipping names in use', () => {
    const doc = runAll(
      {
        type: 'add',
        payload: { id: 'one', primitive: 'box', anchor: [0, 0, 0] },
      },
      {
        type: 'add',
        payload: { id: 'two', primitive: 'box', anchor: [0, 0, 0] },
      },
    )
    expect(nameCopy(doc, 'Peg')).toBe('Peg 1')
    expect(nameCopy(doc, 'Box 1')).toBe('Box 3')
    expect(nameCopy(doc, 'Box 7')).toBe('Box 8')
  })

  it('copies each layer once when a group and its child are both selected', () => {
    const grouped = runAll(groupSmallParts)
    expect(copyLayers(grouped, ['peg', 'base']).root).toEqual(['base'])
  })
})

it('moves every shape inside a moved group', () => {
  const doc = runAll(groupSmallParts, {
    type: 'move',
    payload: { ids: ['base', 'peg'], offset: [10, 0, 0.1] },
  })
  expect(doc.nodes.peg).toMatchObject({ anchor: [-65, -35, 12.1] })
  expect(doc.nodes['small-box']).toMatchObject({ anchor: [-65, -35, 0.1] })
})

it('deletes a group with everything inside it', () => {
  const doc = runAll(groupSmallParts, {
    type: 'delete',
    payload: { ids: ['base'] },
  })
  expect(Object.keys(doc.nodes)).toEqual(['large-box', 'tall-box'])
  expect(doc.root).toEqual(['large-box', 'tall-box'])
})

it('makes every shape inside a group a hole', () => {
  const doc = runAll(groupSmallParts, {
    type: 'setRole',
    payload: { ids: ['base'], role: 'hole' },
  })
  const roles = listShapes(doc.nodes).map(shape => [shape.id, shape.role])
  expect(Object.fromEntries(roles)).toEqual({
    'large-box': 'solid',
    'tall-box': 'solid',
    'small-box': 'hole',
    peg: 'hole',
  })
})

it('reads back a saved document with every role, and rejects a broken tree', () => {
  const saved = runAll(
    groupSmallParts,
    { type: 'setRole', payload: { ids: ['peg'], role: 'intersect' } },
    { type: 'setRole', payload: { ids: ['small-box'], role: 'hole' } },
  )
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

it('reads a shape saved as a clip as an intersect', () => {
  const doc = runAll({
    type: 'setRole',
    payload: { ids: ['peg'], role: 'intersect' },
  })
  const text = JSON.stringify(doc).replace('"intersect"', '"clip"')
  expect(readDocument(text)).toEqual(doc)
})

describe('shape properties', () => {
  it('keeps a cylinder round, its anchor in place and its edge radius below half its height', () => {
    const doc = runAll(
      { type: 'setEdgeRadius', payload: { id: 'peg', radius: 0.8 } },
      { type: 'setSize', payload: { id: 'peg', axis: 1, value: 6 } },
      { type: 'setSize', payload: { id: 'peg', axis: 2, value: 1 } },
    )
    expect(doc.nodes.peg).toMatchObject({
      size: [6, 6, 1],
      anchor: [-75, -35, 12],
      edgeRadius: 0.49,
    })
  })

  it('puts the bottom centre of a group where it is typed, moving it whole', () => {
    const doc = runAll(
      groupSmallParts,
      { type: 'setPosition', payload: { ids: ['base'], axis: 0, value: 0 } },
      { type: 'setPosition', payload: { ids: ['base'], axis: 2, value: 5 } },
    )
    expect(doc.nodes['small-box']).toMatchObject({ anchor: [0, -35, 5] })
    expect(doc.nodes.peg).toMatchObject({ anchor: [0, -35, 17] })
  })

  it('measures a group by what it prints, a lone hole by itself', () => {
    const doc = runAll(groupSmallParts, {
      type: 'setRole',
      payload: { ids: ['peg'], role: 'hole' },
    })
    expect(measureBounds(doc, ['base'])?.size).toEqual([40, 25, 12])
    expect(measureBounds(doc, ['peg'])?.size).toEqual([2, 2, 2])
  })

  it('measures the exact box around a turned shape, rounded edges included', () => {
    const turnBox = (rotation: Vec3, edgeRadius: number) =>
      measureHalfExtents({
        primitive: 'box',
        size: [30, 30, 70],
        rotation,
        edgeRadius,
      })
    const readAll = (half: Vec3) => half.map(value => value.toFixed(6))
    expect(readAll(turnBox([0, 90, 0], 0))).toEqual([
      '35.000000',
      '15.000000',
      '15.000000',
    ])
    expect(turnBox([0, 0, 45], 5)[0]).toBeCloseTo(10 * Math.SQRT2 + 5)
    const standing = measureHalfExtents({
      primitive: 'cylinder',
      size: [15, 15, 1],
      rotation: [0, 90, 0],
      edgeRadius: 0.4,
    })
    expect(readAll(standing)).toEqual(['0.500000', '7.500000', '7.500000'])
  })

  it('reads a turned shape saved by its bottom centre before turning, keeping its middle', () => {
    const disc = {
      id: 'disc',
      kind: 'shape',
      name: 'Hole',
      hidden: false,
      primitive: 'cylinder',
    }
    const old = {
      ...disc,
      size: [15, 15, 1],
      base: [0, 0, 70],
      rotation: [0, 90, 0],
      edgeRadius: 0,
    }
    const doc = readDocument(
      JSON.stringify({ nodes: { disc: old }, root: ['disc'] }),
    )
    expect(doc?.nodes.disc).toMatchObject({ anchor: [0, 0, 63] })
  })

  it('reads a document saved with corners and without rotation, edge radius or role', () => {
    const saved = createTestDocument()
    const nodes = listShapes(saved.nodes).map(
      ({ id, kind, name, hidden, primitive, size, anchor }) => {
        const position = [
          anchor[0] - size[0] / 2,
          anchor[1] - size[1] / 2,
          anchor[2],
        ]
        return [id, { id, kind, name, hidden, primitive, size, position }]
      },
    )
    const text = JSON.stringify({
      nodes: Object.fromEntries(nodes),
      root: saved.root,
    })
    expect(readDocument(text)).toEqual(saved)
  })
})
