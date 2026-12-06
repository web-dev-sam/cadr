import { describe, expect, it } from 'vitest'

import { applyCommand } from '../../document/commands'
import type { Command } from '../../document/commands'
import { createTestDocument } from '../../document/testDocument'
import { planCuts } from '../planCuts'

// A 20 mm cylinder standing 10 mm into the top of the large box, which spans z 0 to 30.
const addHole: Command[] = [
  {
    type: 'add',
    payload: { id: 'hole', primitive: 'cylinder', anchor: [0, 0, 10] },
  },
  { type: 'setRole', payload: { ids: ['hole'], role: 'hole' } },
]

const planAfter = (...commands: Command[]) =>
  planCuts([...addHole, ...commands].reduce(applyCommand, createTestDocument()))

const group = (ids: string[], groupId: string): Command => ({
  type: 'group',
  payload: { ids, groupId },
})

describe('planCuts', () => {
  it('cuts a top-level hole from the solids it reaches into, from their centre', () => {
    const plan = planAfter()
    expect(plan['large-box']?.cuts).toEqual([
      {
        hole: { primitive: 'cylinder', size: [20, 20, 20], edgeRadius: 0 },
        holeRotation: [0, 0, 0],
        solidRotation: [0, 0, 0],
        offset: [0, 0, 5],
      },
    ])
    expect(plan['tall-box']?.cuts).toEqual([])
    expect(plan.hole?.cuts).toEqual([])
  })

  it('keeps a hole to its own group, and lets a group of only holes cut its parent’s', () => {
    expect(
      planAfter(group(['hole', 'tall-box'], 'tower'))['large-box']?.cuts,
    ).toEqual([])
    expect(planAfter(group(['hole'], 'holes'))['large-box']?.cuts).toHaveLength(
      1,
    )
    const nested = planAfter(
      group(['hole'], 'holes'),
      group(['holes', 'large-box'], 'case'),
    )
    expect(nested['large-box']?.cuts).toHaveLength(1)
  })

  it('cuts solids in nested groups from a hole of an outer group', () => {
    const plan = planAfter(
      group(['large-box'], 'inner'),
      group(['inner', 'hole'], 'outer'),
    )
    expect(plan['large-box']?.cuts).toHaveLength(1)
  })

  it('leaves out hidden holes', () => {
    const plan = planAfter({
      type: 'setHidden',
      payload: { id: 'hole', hidden: true },
    })
    expect(plan['large-box']?.cuts).toEqual([])
  })

  it('plans the same cut when a solid moves together with its hole', () => {
    const before = planAfter(group(['large-box', 'hole'], 'case'))
    const after = planAfter(group(['large-box', 'hole'], 'case'), {
      type: 'move',
      payload: { ids: ['case'], offset: [12.3, -4.7, 0] },
    })
    expect(after).toEqual(before)
  })
})
