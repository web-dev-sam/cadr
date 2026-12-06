import { describe, expect, it } from 'vitest'

import { applyCommand } from '../../document/commands'
import type { Command } from '../../document/commands'
import { createTestDocument } from '../../document/testDocument'
import type { Role } from '../../document/types'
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

const setRole = (id: string, role: Role): Command => ({
  type: 'setRole',
  payload: { ids: [id], role },
})

describe('holes', () => {
  it('cuts a top-level hole from the solids it reaches into, from their centre', () => {
    const plan = planAfter()
    expect(plan['large-box']).toEqual({
      geometry: { primitive: 'box', size: [80, 60, 30], edgeRadius: 0 },
      rotation: [0, 0, 0],
      holes: [
        {
          geometry: {
            primitive: 'cylinder',
            size: [20, 20, 20],
            edgeRadius: 0,
          },
          rotation: [0, 0, 0],
          offset: [0, 0, 5],
        },
      ],
      clips: [],
    })
    expect(plan['tall-box']?.holes).toEqual([])
    expect(plan.hole?.holes).toEqual([])
  })

  it('keeps a hole to its own group, and lets a group of only holes cut its parent’s', () => {
    expect(
      planAfter(group(['hole', 'tall-box'], 'tower'))['large-box']?.holes,
    ).toEqual([])
    expect(
      planAfter(group(['hole'], 'holes'))['large-box']?.holes,
    ).toHaveLength(1)
    const nested = planAfter(
      group(['hole'], 'holes'),
      group(['holes', 'large-box'], 'case'),
    )
    expect(nested['large-box']?.holes).toHaveLength(1)
  })

  it('cuts solids in nested groups from a hole of an outer group', () => {
    const plan = planAfter(
      group(['large-box'], 'inner'),
      group(['inner', 'hole'], 'outer'),
    )
    expect(plan['large-box']?.holes).toHaveLength(1)
  })

  it('leaves out hidden holes', () => {
    const plan = planAfter({
      type: 'setHidden',
      payload: { id: 'hole', hidden: true },
    })
    expect(plan['large-box']?.holes).toEqual([])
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

// The tall box stands beside the large box; the small box and its peg are far from both.
describe('clips', () => {
  const clipLarge = [
    group(['large-box', 'tall-box', 'small-box'], 'part'),
    setRole('large-box', 'clip'),
  ]

  it('trims the other solids of its group to its inside, missing ones away entirely', () => {
    const plan = planAfter(
      ...clipLarge,
      setRole('hole', 'solid'),
      group(['part', 'hole'], 'outer'),
    )
    expect(plan['small-box']?.clips).toEqual([[]])
    expect(plan.hole?.clips).toEqual([])
    expect(plan['large-box']).toMatchObject({ holes: [], clips: [] })
  })

  it('reaches solids in nested groups and joins the clips of one group', () => {
    const plan = planAfter(
      setRole('hole', 'clip'),
      {
        type: 'add',
        payload: { id: 'cap', primitive: 'sphere', anchor: [30, 0, 20] },
      },
      setRole('cap', 'clip'),
      group(['large-box'], 'inner'),
      group(['inner', 'hole', 'cap'], 'part'),
    )
    expect(plan['large-box']?.clips).toHaveLength(1)
    expect(plan['large-box']?.clips[0]).toHaveLength(2)
    expect(plan.cap?.clips).toEqual([])
    expect(plan.peg?.clips).toEqual([])
  })

  it('lets a group of only clips trim its parent’s group', () => {
    const plan = planAfter(
      setRole('hole', 'clip'),
      group(['hole'], 'clips'),
      group(['clips', 'large-box'], 'part'),
    )
    expect(plan['large-box']?.clips).toHaveLength(1)
    expect(plan['large-box']?.clips[0]).toHaveLength(1)
    expect(plan['tall-box']?.clips).toEqual([])
  })

  it('does nothing while hidden', () => {
    const plan = planAfter(...clipLarge, {
      type: 'setHidden',
      payload: { id: 'large-box', hidden: true },
    })
    expect(plan['small-box']?.clips).toEqual([])
  })
})
