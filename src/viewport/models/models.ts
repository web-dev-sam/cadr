import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  MathUtils,
  Mesh,
  Quaternion,
  Vector3,
} from 'three'
import type { Object3D } from 'three'

import { measureHalfExtents } from '../../document/tree'
import type { Doc, Id, Vec3 } from '../../document/types'
import type { MeshBuffers, SizedMesh } from '../../kernel/api'
import {
  createAnchorDot,
  createCentreMarks,
  createLoopMaterial,
  disposeMarks,
} from './centreMarks'
import { createMaterials } from './materials'
import type { Look } from './materials'
import { listOffBed } from './offBed'

type BuiltGeometry = { mesh: SizedMesh; geometry: BufferGeometry }

const unitScale = new Vector3(1, 1, 1)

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
 * placed, each kept by id across changes so the camera and tools can hold on to them. Holes and
 * intersects are drawn only in edit mode.
 */
export const createModels = () => {
  const root = new Group()
  // Outside `root`, so picking and measuring never meet the marks.
  const marks = new Group()
  const loops = new Group()
  const dot = createAnchorDot()
  const loopMaterial = createLoopMaterial()
  marks.add(loops, dot)
  const materials = createMaterials()
  const objects = new Map<Id, Object3D>()
  const ids = new WeakMap<Object3D, Id>()
  let geometries = new Map<Id, BuiltGeometry>()
  let doc: Doc = { nodes: {}, root: [], variables: [] }
  let selection: readonly Id[] = []
  let isEditing = false
  let inspected: Id | undefined
  let hovered: Id | undefined
  let bed: Vec3 | undefined
  let offBed = new Set<Id>()

  // Edit mode marks the selection; holding Alt marks the inspected shape in any mode, with its anchor.
  const showCentreMarks = () => {
    for (const shapeLoops of loops.children) disposeMarks(shapeLoops)
    loops.clear()
    const marked = new Set(isEditing ? selection : [])
    if (inspected !== undefined) marked.add(inspected)
    for (const id of marked) {
      const layer = doc.nodes[id]
      const mesh = objects.get(id)
      if (layer?.kind !== 'shape' || mesh === undefined || !isShown(mesh))
        continue
      const shapeLoops = createCentreMarks(layer, loopMaterial)
      mesh.updateWorldMatrix(true, false)
      // Unscaled: the loops are drawn at the layer's size, while its mesh may be stretched to it.
      const centre = new Vector3()
      const turn = new Quaternion()
      mesh.matrixWorld.decompose(centre, turn, new Vector3())
      shapeLoops.matrixAutoUpdate = false
      shapeLoops.matrix.compose(centre, turn, unitScale)
      loops.add(shapeLoops)
    }
    // The anchor, not the centre: the point the position fields set, which X 0 Y 0 Z 0 puts in the plate centre.
    const inspectedLayer =
      inspected === undefined ? undefined : doc.nodes[inspected]
    const inspectedMesh =
      inspected === undefined ? undefined : objects.get(inspected)
    dot.visible =
      inspectedLayer?.kind === 'shape' &&
      inspectedMesh !== undefined &&
      isShown(inspectedMesh)
    if (inspectedLayer?.kind === 'shape')
      dot.position.set(...inspectedLayer.anchor)
  }

  const isTool = (object: Object3D) => {
    const id = ids.get(object)
    const layer = id === undefined ? undefined : doc.nodes[id]
    return layer?.kind === 'shape' && layer.role !== 'solid'
  }

  const paintLayer = (object: Object3D | undefined, look: Look) => {
    object?.traverse(child => {
      if (child instanceof Mesh)
        child.material = materials.find(isTool(child), look)
    })
  }

  const paint = () => {
    root.traverse(child => {
      const id = ids.get(child)
      const look = id !== undefined && offBed.has(id) ? 'offBed' : 'plain'
      if (child instanceof Mesh)
        child.material = materials.find(isTool(child), look)
    })
    if (hovered !== undefined) paintLayer(objects.get(hovered), 'hovered')
    if (isEditing) {
      for (const id of selection) paintLayer(objects.get(id), 'selected')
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
    return new Mesh(geometry, materials.find(false, 'plain'))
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
        object.visible &&= layer.role === 'solid' || isEditing
        object.castShadow = layer.role === 'solid'
        const [x, y, z] = layer.anchor
        const half = measureHalfExtents(layer)
        object.position.set(x, y, z + half[2])
        const [turnX, turnY, turnZ] = layer.rotation.map(MathUtils.degToRad)
        object.rotation.set(turnX ?? 0, turnY ?? 0, turnZ ?? 0)
        const builtSize = geometries.get(id)?.mesh.builtSize ?? layer.size
        const [stretchX = 1, stretchY = 1, stretchZ = 1] = layer.size.map(
          (side, axis) => side / (builtSize[axis] ?? side),
        )
        object.scale.set(stretchX, stretchY, stretchZ)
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
    offBed =
      bed === undefined
        ? new Set()
        : listOffBed(root, ids.get.bind(ids), doc, bed)
    paint()
  }

  return {
    root,
    marks,
    showDocument: (next: Doc) => {
      doc = next
      sync()
    },
    showMeshes: (meshes: Record<Id, SizedMesh>) => {
      const old = geometries
      geometries = new Map(
        Object.entries(meshes).map(([id, mesh]): [Id, BuiltGeometry] => {
          const kept = old.get(id)
          if (kept?.mesh === mesh) return [id, kept]
          return [id, { mesh, geometry: buildGeometry(mesh.buffers) }]
        }),
      )
      sync()
      for (const [id, { geometry }] of old) {
        if (geometries.get(id)?.geometry !== geometry) geometry.dispose()
      }
    },
    showSelection: (shown: readonly Id[], isEditMode: boolean) => {
      selection = shown
      const isModeChanged = isEditMode !== isEditing
      isEditing = isEditMode
      if (isModeChanged) sync()
      else paint()
    },
    showInspected: (id: Id | undefined) => {
      inspected = id
      showCentreMarks()
    },
    showHovered: (id: Id | undefined) => {
      hovered = id
      paint()
    },
    showBed: (size: Vec3) => {
      bed = size
      sync()
    },
    listOffBed: () => [...offBed],
    find: (id: Id) => objects.get(id),
    findId: (object: Object3D) => ids.get(object),
    dispose: () => {
      for (const { geometry } of geometries.values()) geometry.dispose()
      disposeMarks(marks)
      loopMaterial.dispose()
      materials.dispose()
    },
  }
}
