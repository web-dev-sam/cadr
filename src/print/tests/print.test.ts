import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { applyCommand } from '../../document/commands'
import type { Command } from '../../document/commands'
import { createTestDocument } from '../../document/tests/testDocument'
import type { MeshBuffers } from '../../kernel/api'
import { writeGlb } from '../gltf'
import { planExport } from '../planExport'
import { writeStl } from '../stl'
import { writeThreeMf } from '../threeMf'

// A 10 mm cube the way the kernel meshes it: every face has its own four corners.
const createCube = (): MeshBuffers => {
  const faces = [
    [
      [0, 0, 0],
      [0, 10, 0],
      [10, 10, 0],
      [10, 0, 0],
    ],
    [
      [0, 0, 10],
      [10, 0, 10],
      [10, 10, 10],
      [0, 10, 10],
    ],
    [
      [0, 0, 0],
      [10, 0, 0],
      [10, 0, 10],
      [0, 0, 10],
    ],
    [
      [0, 10, 0],
      [0, 10, 10],
      [10, 10, 10],
      [10, 10, 0],
    ],
    [
      [0, 0, 0],
      [0, 0, 10],
      [0, 10, 10],
      [0, 10, 0],
    ],
    [
      [10, 0, 0],
      [10, 10, 0],
      [10, 10, 10],
      [10, 0, 10],
    ],
  ]
  const triangles = [...faces.keys()].flatMap(index =>
    [0, 1, 2, 0, 2, 3].map(corner => index * 4 + corner),
  )
  return {
    vertices: new Float32Array(faces.flat(2)),
    normals: new Float32Array(faces.length * 12),
    triangles: new Uint32Array(triangles),
  }
}

describe('planExport', () => {
  it('makes one object per top-level layer, leaving out holes and hidden layers', () => {
    const commands: Command[] = [
      {
        type: 'group',
        payload: { ids: ['small-box', 'peg'], groupId: 'base' },
      },
      { type: 'setRole', payload: { ids: ['peg'], role: 'hole' } },
      { type: 'setHidden', payload: { id: 'tall-box', hidden: true } },
    ]
    const doc = commands.reduce(applyCommand, createTestDocument())
    const objects = planExport(doc)
    expect(objects.map(object => object.name)).toEqual(['Large box', 'Group 1'])
    expect(objects[1]?.parts).toHaveLength(1)
    expect(objects[0]?.parts[0]).toMatchObject({
      rotation: [0, 0, 0],
      centre: [0, 0, 15],
    })
  })

  it('leaves out intersects', () => {
    const commands: Command[] = [
      {
        type: 'group',
        payload: { ids: ['small-box', 'peg'], groupId: 'base' },
      },
      { type: 'setRole', payload: { ids: ['peg'], role: 'intersect' } },
    ]
    const doc = commands.reduce(applyCommand, createTestDocument())
    const base = planExport(doc).find(object => object.name === 'Group 1')
    expect(base?.parts).toHaveLength(1)
  })
})

describe('mesh files', () => {
  it('writes a binary STL with a facet per triangle and outward normals', () => {
    const bytes = writeStl([createCube()])
    const view = new DataView(bytes.buffer)
    expect(bytes.length).toBe(84 + 12 * 50)
    expect(view.getUint32(80, true)).toBe(12)
    const firstNormal = [0, 1, 2].map(axis =>
      view.getFloat32(84 + axis * 4, true),
    )
    expect(firstNormal).toEqual([0, 0, -1])
  })

  it('writes a 3MF whose objects share their corners, moved onto the bed centre', () => {
    const files = unzipSync(
      writeThreeMf([{ name: 'Cube & co', mesh: createCube() }], [128, 128, 0]),
    )
    expect(Object.keys(files).sort()).toEqual([
      '3D/3dmodel.model',
      '[Content_Types].xml',
      '_rels/.rels',
    ])
    const model = strFromU8(files['3D/3dmodel.model'] ?? new Uint8Array())
    expect(model.match(/<vertex /g)).toHaveLength(8)
    expect(model.match(/<triangle /g)).toHaveLength(12)
    expect(model).toContain('name="Cube &amp; co"')
    expect(model).toContain('transform="1 0 0 0 1 0 0 0 1 128 128 0"')
  })

  it('writes a GLB in metres with Y up, one named node per object', () => {
    const glb = writeGlb([{ name: 'Cube', mesh: createCube() }])
    const view = new DataView(glb.buffer)
    expect(view.getUint32(0, true)).toBe(0x46546c67)
    expect(view.getUint32(8, true)).toBe(glb.length)
    const jsonLength = view.getUint32(12, true)
    const json: unknown = JSON.parse(
      new TextDecoder().decode(glb.subarray(20, 20 + jsonLength)),
    )
    const centimetre = expect.closeTo(0.01, 6)
    expect(json).toMatchObject({
      nodes: [{ name: 'Cube', mesh: 0 }],
      accessors: [
        {
          count: 24,
          type: 'VEC3',
          min: [0, 0, expect.closeTo(-0.01, 6)],
          max: [centimetre, centimetre, 0],
        },
        { count: 24 },
        { count: 36 },
      ],
    })
  })
})
