import { describe, expect, it } from 'vitest'

import { readDocument } from '../../document/storage'
import { planCuts } from '../../kernel/planCuts'
import { createRaspberryPi4Case } from '../raspberryPi4Case'

describe('Raspberry Pi 4 case bottom', () => {
  const doc = createRaspberryPi4Case()

  it('is a whole document that saves and loads unchanged', () => {
    expect(readDocument(JSON.stringify(doc))).toEqual(doc)
  })

  it('cuts the inside, every port and the screw holes from the walls, and the screw holes from the standoffs', () => {
    const plan = planCuts(doc)
    expect(plan.walls?.holes).toHaveLength(1 + 8 + 4)
    for (const index of [0, 1, 2, 3]) {
      expect(plan[`standoff-${index}`]?.holes).toHaveLength(1)
    }
  })

  it('puts the standoffs 58 by 49 mm apart, as the board’s holes are', () => {
    const anchors = [0, 1, 2, 3].map(index => {
      const layer = doc.nodes[`standoff-${index}`]
      return layer?.kind === 'shape' ? layer.anchor : [0, 0, 0]
    })
    const across = anchors.map(([x = 0]) => x)
    const deep = anchors.map(([, y = 0]) => y)
    expect(Math.max(...across) - Math.min(...across)).toBe(58)
    expect(Math.max(...deep) - Math.min(...deep)).toBe(49)
  })
})
