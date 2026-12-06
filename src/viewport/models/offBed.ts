import { Box3, Mesh, Vector3 } from 'three'
import type { Object3D } from 'three'

import type { Doc, Id, Vec3 } from '../../document/types'

const meshSlack = 0.01

/** The printed shapes drawn under `root` that reach past the bed, measured on what the kernel built. */
export const listOffBed = (
  root: Object3D,
  findId: (object: Object3D) => Id | undefined,
  doc: Doc,
  [width, depth, height]: Vec3,
) => {
  const bed = new Box3(
    new Vector3(-width / 2 - meshSlack, -depth / 2 - meshSlack, -meshSlack),
    new Vector3(
      width / 2 + meshSlack,
      depth / 2 + meshSlack,
      height + meshSlack,
    ),
  )
  root.updateMatrixWorld(true)
  const offBed = new Set<Id>()
  root.traverseVisible(child => {
    const id = findId(child)
    const layer = id === undefined ? undefined : doc.nodes[id]
    if (!(child instanceof Mesh) || layer?.kind !== 'shape') return
    if (layer.role !== 'solid') return
    if (!bed.containsBox(new Box3().setFromObject(child, true)))
      offBed.add(layer.id)
  })
  return offBed
}
