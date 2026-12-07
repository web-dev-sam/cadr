import { describe, expect, it } from 'vitest'

import { applyCommand } from '../../commands'
import type { Command } from '../../commands'
import type { Doc, Primitive, Vec3 } from '../../types'
import { measureExtents } from '../extents'

const add = (id: string, primitive: Primitive): Command => ({
  type: 'add',
  payload: { id, primitive, anchor: [0, 0, 0] },
})

const runAll = (...commands: Command[]) =>
  commands.reduce<Doc>(applyCommand, { nodes: {}, root: [], variables: [] })

const readSize = (doc: Doc, id: string) => {
  const layer = doc.nodes[id]
  return layer?.kind === 'shape' ? layer.size.map(side => side.toFixed(3)) : []
}

describe('shapes', () => {
  it('measures the exact box around a turned shape, rounded edges included', () => {
    const turnBox = (rotation: Vec3, edgeRadius: number) =>
      measureExtents({
        primitive: 'box',
        size: [30, 30, 70],
        detail: 0,
        rotation,
        edgeRadius,
      }).high
    const readAll = (half: Vec3) => half.map(value => value.toFixed(6))
    expect(readAll(turnBox([0, 90, 0], 0))).toEqual([
      '35.000000',
      '15.000000',
      '15.000000',
    ])
    expect(turnBox([0, 0, 45], 5)[0]).toBeCloseTo(10 * Math.SQRT2 + 5)
    const standing = measureExtents({
      primitive: 'cylinder',
      size: [15, 15, 1],
      detail: 0,
      rotation: [0, 90, 0],
      edgeRadius: 0.4,
    })
    expect(readAll(standing.high)).toEqual(['0.500000', '7.500000', '7.500000'])
  })

  it('measures a turned wedge from its middle, its box off to one side', () => {
    const { low, high } = measureExtents({
      primitive: 'wedge',
      size: [20, 10, 20],
      detail: 0,
      rotation: [0, 45, 0],
      edgeRadius: 0,
    })
    expect(low[0]).toBeCloseTo(-10 * Math.SQRT2)
    expect(high[0]).toBeCloseTo(0)
    expect(high[2]).toBeCloseTo(10 * Math.SQRT2)
  })

  it('keeps a prism regular: its depth sets its width, and other sides keep the width', () => {
    const hexagon = runAll(add('nut', 'prism'), {
      type: 'setSize',
      payload: { id: 'nut', axis: 1, value: 5.4 },
    })
    expect(readSize(hexagon, 'nut')).toEqual(['6.235', '5.400', '20.000'])
    const square = applyCommand(hexagon, {
      type: 'setDetail',
      payload: { id: 'nut', value: 4 },
    })
    expect(readSize(square, 'nut')).toEqual(['6.235', '6.235', '20.000'])
  })

  it('follows a variable in a prism’s depth until its width is typed', () => {
    const doc = runAll(
      add('nut', 'prism'),
      { type: 'addVariable', payload: { name: 'nut', formula: '5.4' } },
      {
        type: 'setFormula',
        payload: { id: 'nut', field: 'depth', text: '$nut' },
      },
      { type: 'setVariable', payload: { name: 'nut', formula: '6' } },
    )
    expect(readSize(doc, 'nut').slice(0, 2)).toEqual(['6.928', '6.000'])
    const typed = applyCommand(doc, {
      type: 'setFormula',
      payload: { id: 'nut', field: 'width', text: '10' },
    }).nodes.nut
    expect(typed?.kind === 'shape' ? typed.formulas : undefined).toEqual({})
  })

  it('keeps a tube open: its wall stays under its radius as either changes', () => {
    const thick = runAll(add('pipe', 'tube'), {
      type: 'setDetail',
      payload: { id: 'pipe', value: 50 },
    })
    expect(thick.nodes.pipe).toMatchObject({ detail: 9.99 })
    const narrow = applyCommand(thick, {
      type: 'setSize',
      payload: { id: 'pipe', axis: 0, value: 6 },
    })
    expect(narrow.nodes.pipe).toMatchObject({ size: [6, 6, 20], detail: 2.99 })
  })
})
