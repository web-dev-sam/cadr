import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import type { Object3D } from 'three'

import { measureHalfExtents } from '../document/tree'
import type { Doc, Id } from '../document/types'
import type { MeshBuffers } from '../kernel/api'
import { createCentreMarks, disposeLines } from './centreMarks'

type BuiltGeometry = { buffers: MeshBuffers; geometry: BufferGeometry }

const buildGeometry = ({ vertices, normals, triangles }: MeshBuffers) => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(vertices, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setIndex(new BufferAttribute(triangles, 1))
  return geometry
}

/** Drawn, counting the groups around it: a hidden group hides what it holds. */
export const isShown = (object: Object3D) => {
  for (
    let ancestor: Object3D | null = object;
    ancestor;
    ancestor = ancestor.parent
  ) {
    if (!ancestor.visible) return false
  }
  return true
}

// Half the exact box around each shape as turned, by mesh: a mesh's own box only approximates
// curves, and a turned box around it overshoots.
const halfExtents = new WeakMap<Object3D, Vector3>()

const measureMesh = (mesh: Mesh) => {
  const half = halfExtents.get(mesh)
  if (half === undefined) return new Box3().setFromObject(mesh)
  const centre = mesh.getWorldPosition(new Vector3())
  return new Box3(centre.clone().sub(half), centre.add(half))
}

/** The box around what is drawn of `targets`, empty when nothing is. */
export const measureShown = (targets: readonly Object3D[]) => {
  const bounds = new Box3()
  for (const target of targets) {
    if (!isShown(target)) continue
    target.updateWorldMatrix(true, true)
    target.traverseVisible(child => {
      if (child instanceof Mesh) bounds.union(measureMesh(child))
    })
  }
  return bounds
}

/** The box of every drawn shape under `root` that is not one of `targets` or inside them. */
export const listOtherBounds = (
  root: Object3D,
  targets: readonly Object3D[],
) => {
  const moving = new Set<Object3D>()
  for (const target of targets) target.traverse(child => moving.add(child))
  const others: Box3[] = []
  root.updateWorldMatrix(true, true)
  root.traverseVisible(child => {
    if (child instanceof Mesh && !moving.has(child))
      others.push(measureMesh(child))
  })
  return others
}

/**
 * The document as three.js objects: a Group per group, a Mesh per shape turned about its centre and
 * placed, each kept by id across changes so the camera and tools can hold on to them.
 */
export const createModels = () => {
  const root = new Group()
  // Outside `root`, so picking and measuring never meet the marks.
  const marks = new Group()
  const material = new MeshStandardMaterial({ color: 0x8aa4c8, roughness: 0.6 })
  const selectedMaterial = new MeshStandardMaterial({
    color: 0x5b8de0,
    roughness: 0.6,
  })
  const objects = new Map<Id, Object3D>()
  const ids = new WeakMap<Object3D, Id>()
  let geometries = new Map<Id, BuiltGeometry>()
  let doc: Doc = { nodes: {}, root: [] }
  let selection: readonly Id[] = []
  let isSelectionShown = false

  const showCentreMarks = () => {
    for (const loops of marks.children) disposeLines(loops)
    marks.clear()
    for (const id of selection) {
      const layer = doc.nodes[id]
      const mesh = objects.get(id)
      if (layer?.kind !== 'shape' || mesh === undefined || !isShown(mesh))
        continue
      const loops = createCentreMarks(layer)
      mesh.updateWorldMatrix(true, false)
      loops.matrixAutoUpdate = false
      loops.matrix.copy(mesh.matrixWorld)
      marks.add(loops)
    }
  }

  const paint = () => {
    root.traverse(child => {
      if (child instanceof Mesh) child.material = material
    })
    marks.visible = isSelectionShown
    if (!isSelectionShown) return
    for (const id of selection) {
      objects.get(id)?.traverse(child => {
        if (child instanceof Mesh) child.material = selectedMaterial
      })
    }
    showCentreMarks()
  }

  const findOrCreate = (id: Id): Object3D | undefined => {
    const layer = doc.nodes[id]
    const existing = objects.get(id)
    if (layer?.kind === 'group')
      return existing instanceof Group ? existing : new Group()
    const geometry = geometries.get(id)?.geometry
    if (geometry === undefined) return undefined
    if (existing instanceof Mesh) {
      existing.geometry = geometry
      return existing
    }
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = true
    return mesh
  }

  const addChildren = (
    parent: Object3D,
    children: readonly Id[],
    seen: Set<Id>,
  ) => {
    parent.clear()
    for (const id of children) {
      const layer = doc.nodes[id]
      const object = findOrCreate(id)
      if (layer === undefined || object === undefined) continue
      object.visible = !layer.hidden
      if (layer.kind === 'shape') {
        const [x, y, z] = layer.anchor
        const half = measureHalfExtents(layer)
        object.position.set(x, y, z + half[2])
        const [turnX, turnY, turnZ] = layer.rotation.map(MathUtils.degToRad)
        object.rotation.set(turnX ?? 0, turnY ?? 0, turnZ ?? 0)
        halfExtents.set(object, new Vector3(...half))
      } else {
        object.position.set(0, 0, 0)
        addChildren(object, layer.children, seen)
      }
      objects.set(id, object)
      ids.set(object, id)
      seen.add(id)
      parent.add(object)
    }
  }

  const sync = () => {
    const seen = new Set<Id>()
    addChildren(root, doc.root, seen)
    for (const id of objects.keys()) {
      if (!seen.has(id)) objects.delete(id)
    }
    paint()
  }

  return {
    root,
    marks,
    showDocument: (next: Doc) => {
      doc = next
      sync()
    },
    showMeshes: (meshes: Record<Id, MeshBuffers>) => {
      const old = geometries
      geometries = new Map(
        Object.entries(meshes).map(([id, buffers]): [Id, BuiltGeometry] => {
          const kept = old.get(id)
          if (kept?.buffers === buffers) return [id, kept]
          return [id, { buffers, geometry: buildGeometry(buffers) }]
        }),
      )
      sync()
      for (const [id, { geometry }] of old) {
        if (geometries.get(id)?.geometry !== geometry) geometry.dispose()
      }
    },
    showSelection: (ids: readonly Id[], isShown: boolean) => {
      selection = ids
      isSelectionShown = isShown
      paint()
    },
    find: (id: Id) => objects.get(id),
    findId: (object: Object3D) => ids.get(object),
    dispose: () => {
      for (const { geometry } of geometries.values()) geometry.dispose()
      disposeLines(marks)
      material.dispose()
      selectedMaterial.dispose()
    },
  }
}
