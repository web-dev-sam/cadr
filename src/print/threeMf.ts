import { strToU8, zipSync } from 'fflate'

import type { Vec3 } from '../document/types'
import type { MeshBuffers } from '../kernel/api'

export type NamedMesh = { name: string; mesh: MeshBuffers }

// Points closer than this are one: the kernel repeats a vertex for every face it borders, and a
// slicer needs them shared to see a closed solid.
const weldStep = 1e-4

const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`

const relationships = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`

const xmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}

const escapeXml = (text: string) =>
  text.replace(/[&<>"']/g, character => xmlEntities[character] ?? character)

const formatNumber = (value: number) => String(Number(value.toFixed(4)))

const weldMesh = ({ vertices, triangles }: MeshBuffers) => {
  const points: number[] = []
  const indexByKey = new Map<string, number>()
  const remap = [...Array(vertices.length / 3).keys()].map(index => {
    const point = [0, 1, 2].map(axis => vertices[index * 3 + axis] ?? 0)
    const key = point.map(value => Math.round(value / weldStep)).join(',')
    const known = indexByKey.get(key)
    if (known !== undefined) return known
    indexByKey.set(key, points.length / 3)
    points.push(...point)
    return points.length / 3 - 1
  })
  const faces: [number, number, number][] = []
  for (let corner = 0; corner < triangles.length; corner += 3) {
    const [first = 0, second = 0, third = 0] = [0, 1, 2].map(
      step => remap[triangles[corner + step] ?? 0] ?? 0,
    )
    if (first !== second && second !== third && first !== third)
      faces.push([first, second, third])
  }
  return { points, faces }
}

const writeObject = ({ name, mesh }: NamedMesh, id: number) => {
  const { points, faces } = weldMesh(mesh)
  const vertices = []
  for (let index = 0; index < points.length; index += 3) {
    const [x = 0, y = 0, z = 0] = points
      .slice(index, index + 3)
      .map(formatNumber)
    vertices.push(`<vertex x="${x}" y="${y}" z="${z}"/>`)
  }
  const triangles = faces.map(
    ([first, second, third]) =>
      `<triangle v1="${first}" v2="${second}" v3="${third}"/>`,
  )
  return `<object id="${id}" name="${escapeXml(name)}" type="model"><mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object>`
}

/** A 3MF package with one object per mesh, shifted by `offset` so the plate centre lands on the bed's. */
export const writeThreeMf = (
  objects: readonly NamedMesh[],
  offset: Vec3,
): Uint8Array => {
  const [x, y, z] = offset.map(formatNumber)
  const resources = objects.map((object, index) =>
    writeObject(object, index + 1),
  )
  const items = Array.from(
    objects.keys(),
    index =>
      `<item objectid="${index + 1}" transform="1 0 0 0 1 0 0 0 1 ${x} ${y} ${z}"/>`,
  )
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">cadr</metadata><resources>${resources.join('')}</resources><build>${items.join('')}</build></model>`
  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(relationships),
    '3D/3dmodel.model': strToU8(model),
  })
}
