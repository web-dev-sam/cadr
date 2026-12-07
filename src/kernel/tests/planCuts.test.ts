import Module from 'manifold-3d'
import { beforeAll, describe, expect, it } from 'vitest'

import { applyCommand } from '../../document/commands'
import type { Command } from '../../document/commands'
import { createTestDocument } from '../../document/tests/testDocument'
import { measureHalfExtents } from '../../document/tree'
import type { Axis, Role, Vec3 } from '../../document/types'
import type { MeshBuffers } from '../api'
import { planCuts } from '../planCuts'
import { createSolids } from '../solids'

type Built = { volume: number; low: Vec3; high: Vec3 }

const axes: Axis[] = [0, 1, 2]
const largeBox = 80 * 60 * 30

let solids: ReturnType<typeof createSolids>

beforeAll(async () => {
  const wasm = await Module()
  wasm.setup()
  solids = createSolids(wasm)
})

const runAll = (commands: readonly Command[]) =>
  commands.reduce(applyCommand, createTestDocument())

/** The volume, as the sum of the signed cones from the origin to every triangle, and the box round it. */
const measureMesh = (
  { vertices, triangles }: MeshBuffers,
  centre: Vec3,
): Built => {
  const readCorner = (index: number): Vec3 => {
    const start = (triangles[index] ?? 0) * 3
    return [
      (vertices[start] ?? 0) + centre[0],
      (vertices[start + 1] ?? 0) + centre[1],
      (vertices[start + 2] ?? 0) + centre[2],
    ]
  }
  let volume = 0
  const low: Vec3 = [Infinity, Infinity, Infinity]
  const high: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (let index = 0; index < triangles.length; index += 3) {
    const first = readCorner(index)
    const second = readCorner(index + 1)
    const third = readCorner(index + 2)
    volume +=
      (first[0] * (second[1] * third[2] - second[2] * third[1]) +
        first[1] * (second[2] * third[0] - second[0] * third[2]) +
        first[2] * (second[0] * third[1] - second[1] * third[0])) /
      6
    for (const corner of [first, second, third])
      for (const axis of axes) {
        low[axis] = Math.min(low[axis], corner[axis])
        high[axis] = Math.max(high[axis], corner[axis])
      }
  }
  return { volume, low, high }
}

/** Every shape as the kernel draws it after the commands, placed in the world. */
const buildAfter = (...commands: Command[]) => {
  const doc = runAll(commands)
  const plan = Object.entries(planCuts(doc))
  const meshes = solids.buildShapes(plan.map(([, request]) => request))
  const built: Record<string, Built> = {}
  plan.forEach(([id], index) => {
    const shape = doc.nodes[id]
    const mesh = meshes[index]
    if (shape?.kind !== 'shape' || mesh === undefined) return
    const [x, y, z] = shape.anchor
    built[id] = measureMesh(mesh, [x, y, z + measureHalfExtents(shape)[2]])
  })
  return built
}

/** Within half a percent: curves are straight segments, and holes and intersects grow 0.01 mm every way. */
const checkVolume = (built: Built | undefined, expected: number) =>
  expect(Math.abs((built?.volume ?? Number.NaN) / expected - 1)).toBeLessThan(
    0.005,
  )

const group = (ids: string[], groupId: string): Command => ({
  type: 'group',
  payload: { ids, groupId },
})

const setRole = (id: string, role: Role): Command => ({
  type: 'setRole',
  payload: { ids: [id], role },
})

const hide = (id: string): Command => ({
  type: 'setHidden',
  payload: { id, hidden: true },
})

const addBox = (
  id: string,
  anchor: Vec3,
  size: Vec3 = [20, 20, 20],
): Command[] => [
  { type: 'add', payload: { id, primitive: 'box', anchor } },
  ...axes.map((axis): Command => ({
    type: 'setSize',
    payload: { id, axis, value: size[axis] },
  })),
]

// A 20 mm cylinder standing 10 mm into the top of the large box, which spans z 0 to 30.
const addHole: Command[] = [
  {
    type: 'add',
    payload: { id: 'hole', primitive: 'cylinder', anchor: [0, 0, 20] },
  },
  setRole('hole', 'hole'),
]
const cutBox = largeBox - Math.PI * 10 ** 2 * 10

describe('holes', () => {
  it('cuts a top-level hole from the solids it reaches, where it reaches them', () => {
    const built = buildAfter(...addHole)
    checkVolume(built['large-box'], cutBox)
    checkVolume(built['tall-box'], 30 * 30 * 70)
    checkVolume(built.hole, Math.PI * 10 ** 2 * 20)
  })

  it('keeps a hole to its own group, and lets a group of only holes cut its parent’s', () => {
    const tower = buildAfter(...addHole, group(['hole', 'tall-box'], 'tower'))
    checkVolume(tower['large-box'], largeBox)
    const nested = buildAfter(
      ...addHole,
      group(['hole'], 'holes'),
      group(['holes', 'large-box'], 'case'),
    )
    checkVolume(nested['large-box'], cutBox)
  })

  it('cuts solids in nested groups from a hole of an outer group', () => {
    const built = buildAfter(
      ...addHole,
      group(['large-box'], 'inner'),
      group(['inner', 'hole'], 'outer'),
    )
    checkVolume(built['large-box'], cutBox)
  })

  it('cuts nothing while hidden', () => {
    checkVolume(buildAfter(...addHole, hide('hole'))['large-box'], largeBox)
  })

  it('plans the same cut when a solid moves together with its hole', () => {
    const grouped = [...addHole, group(['large-box', 'hole'], 'case')]
    const moved: Command = {
      type: 'move',
      payload: { ids: ['case'], offset: [12.3, -4.7, 0] },
    }
    expect(planCuts(runAll([...grouped, moved]))).toEqual(
      planCuts(runAll(grouped)),
    )
  })
})

// The dome is an intersect the size of the large box; the arm sticks 10 mm out of its right side.
const intersectPart = [
  ...addBox('dome', [0, 0, 0], [80, 60, 30]),
  setRole('dome', 'intersect'),
  ...addBox('arm', [40, 0, 0]),
  group(['dome', 'large-box', 'arm', 'small-box'], 'part'),
]

describe('intersects', () => {
  it('keeps only what of its group’s other solids is inside it, nothing of one entirely outside', () => {
    const built = buildAfter(...intersectPart)
    checkVolume(built.arm, 10 * 20 * 20)
    checkVolume(built['large-box'], largeBox)
    expect(built['small-box']?.volume).toBe(0)
    checkVolume(built['tall-box'], 30 * 30 * 70)
    checkVolume(built.dome, largeBox)
  })

  it('trims a moved part where it now meets the intersect', () => {
    const { arm } = buildAfter(...intersectPart, {
      type: 'move',
      payload: { ids: ['arm'], offset: [5, 0, 0] },
    })
    expect(arm?.low[0]).toBeCloseTo(35, 1)
    expect(arm?.high[0]).toBeCloseTo(40, 1)
    checkVolume(arm, 5 * 20 * 20)
  })

  it('keeps what is inside any intersect of one group, then only what an outer group’s intersect keeps too', () => {
    const built = buildAfter(
      ...addBox('left', [-30, 0, 0]),
      setRole('left', 'intersect'),
      ...addBox('right', [30, 0, 0]),
      setRole('right', 'intersect'),
      group(['large-box', 'left', 'right'], 'inner'),
      ...addBox('top', [0, 0, 10], [100, 20, 20]),
      setRole('top', 'intersect'),
      group(['inner', 'top'], 'outer'),
    )
    checkVolume(built['large-box'], 2 * 20 * 20 * 10)
  })

  it('masks with every shape of a group set to Intersect, trimming its parent’s group', () => {
    const built = buildAfter(
      ...addBox('left', [-30, 0, 0]),
      ...addBox('right', [30, 0, 0]),
      group(['left', 'right'], 'mask'),
      setRole('mask', 'intersect'),
      group(['mask', 'large-box'], 'part'),
    )
    checkVolume(built['large-box'], 2 * 20 * 20 * 20)
  })

  it('trims nothing while hidden', () => {
    const built = buildAfter(...intersectPart, hide('dome'))
    checkVolume(built.arm, 20 * 20 * 20)
    checkVolume(built['small-box'], 40 * 25 * 12)
  })
})
