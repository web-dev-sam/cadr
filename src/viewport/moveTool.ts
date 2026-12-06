import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
} from 'three'
import type { Box3, Object3D, PerspectiveCamera, Vector2 } from 'three'

import type { Axis } from '../document/types'
import { measureShown } from './models/models'
import { planMove, planPlaneMove } from './placement'
import type { MovePlan } from './placement'

/** A world axis, or the shape's own axis once it is turned (its width, depth or height). */
export type AxisGuide = { axis: Axis; isAlongShape: boolean }

type MoveSetup = {
  parent: Object3D
  camera: PerspectiveCamera
  grid: number
}

type Move = {
  targets: readonly Object3D[]
  others: readonly Box3[]
  bounds: Box3
  ghost: Group
  axes: Group
  guides: Group
}

const axisColors = [0xe5484d, 0x30a46c, 0x0090ff]
const idleOpacity = 0.3

const worldAxes = [
  new Vector3(1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, 0, 1),
]

// WebGL draws lines one pixel wide, whatever the zoom.
const createAxes = (bounds: Box3) => {
  const sphere = bounds.getBoundingSphere(new Sphere())
  const reach = sphere.radius * 4
  const axes = new Group()
  axes.position.copy(sphere.center)
  axisColors.forEach((color, index) => {
    const direction = worldAxes[index] ?? new Vector3()
    const line = new Line(
      new BufferGeometry().setFromPoints([
        direction.clone().multiplyScalar(-reach),
        direction.clone().multiplyScalar(reach),
      ]),
      new LineBasicMaterial({
        color,
        transparent: true,
        opacity: idleOpacity,
        depthTest: false,
      }),
    )
    line.renderOrder = 1
    line.visible = index !== 2
    axes.add(line)
  })
  return axes
}

const disposeAxes = (axes: Group) => {
  for (const line of axes.children) {
    if (!(line instanceof Line)) continue
    line.geometry.dispose()
    if (line.material instanceof LineBasicMaterial) line.material.dispose()
  }
}

/** One axis line through the selection, drawn while a property field for that axis is hovered. */
export const createAxisGuide = (parent: Object3D) => {
  const line = new Line(
    new BufferGeometry(),
    new LineBasicMaterial({ transparent: true, depthTest: false }),
  )
  line.renderOrder = 1
  line.visible = false
  parent.add(line)

  return {
    show: (targets: readonly Object3D[], guide: AxisGuide | undefined) => {
      const bounds = measureShown(targets)
      const [target] = targets
      line.visible = guide !== undefined && !bounds.isEmpty()
      if (guide === undefined || target === undefined || !line.visible) return
      const sphere = bounds.getBoundingSphere(new Sphere())
      const direction = (worldAxes[guide.axis] ?? new Vector3()).clone()
      if (guide.isAlongShape && targets.length === 1)
        direction.applyQuaternion(target.getWorldQuaternion(new Quaternion()))
      const reach = sphere.radius * 4
      line.geometry.dispose()
      line.geometry = new BufferGeometry().setFromPoints([
        sphere.center.clone().addScaledVector(direction, -reach),
        sphere.center.clone().addScaledVector(direction, reach),
      ])
      line.material.color.set(axisColors[guide.axis] ?? 0)
    },
    dispose: () => {
      parent.remove(line)
      line.geometry.dispose()
      line.material.dispose()
    },
  }
}

/** Moves layers along the plate or a world axis: a faint copy follows the cursor until a click places it. */
export const createMoveTool = ({ parent, camera, grid }: MoveSetup) => {
  const ghostMaterial = new MeshStandardMaterial({
    color: 0x5b8de0,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
  let move: Move | undefined

  const finish = () => {
    if (move === undefined) return
    parent.remove(move.ghost, move.axes, move.guides)
    disposeAxes(move.axes)
    disposeAxes(move.guides)
    move = undefined
  }

  // A line in the snap's axis colour from the copy to the shape it lines up with, both on the shared plane.
  const showGuides = ({ bounds, guides }: Move, plan: MovePlan | undefined) => {
    disposeAxes(guides)
    guides.clear()
    const offset = plan?.offset ?? new Vector3()
    for (const { axis, value, other } of plan?.snaps ?? []) {
      const from = bounds.getCenter(new Vector3()).add(offset)
      const to = other.getCenter(new Vector3())
      from.setComponent(axis, value)
      to.setComponent(axis, value)
      const line = new Line(
        new BufferGeometry().setFromPoints([from, to]),
        new LineBasicMaterial({
          color: axisColors[axis] ?? 0,
          transparent: true,
          depthTest: false,
        }),
      )
      line.renderOrder = 1
      guides.add(line)
    }
  }

  const createGhost = (targets: readonly Object3D[]) => {
    const ghost = new Group()
    for (const target of targets) {
      const copy = target.clone()
      copy.traverse(child => {
        if (!(child instanceof Mesh)) return
        child.material = ghostMaterial
        child.castShadow = false
      })
      ghost.add(copy)
    }
    ghost.visible = false
    return ghost
  }

  return {
    isMoving: () => move !== undefined,
    /** False when nothing of `targets` is drawn, so there is nothing to move; `others` are the boxes it snaps to. */
    start: (targets: readonly Object3D[], others: readonly Box3[]) => {
      finish()
      const bounds = measureShown(targets)
      if (bounds.isEmpty()) return false
      const ghost = createGhost(targets)
      const axes = createAxes(bounds)
      const guides = new Group()
      parent.add(ghost, axes, guides)
      move = { targets, others, bounds, ghost, axes, guides }
      return true
    },
    follow: (cursor: Vector2, viewSize: Vector2, isPlanar: boolean) => {
      if (move === undefined) return undefined
      const { bounds, others } = move
      const request = { camera, viewSize, cursor, bounds, grid, others }
      const plan = isPlanar ? planPlaneMove(request) : planMove(request)
      move.axes.children.forEach((line, index) => {
        line.visible = !isPlanar || index !== 2
        if (line instanceof Line && line.material instanceof LineBasicMaterial)
          line.material.opacity = plan?.axes.includes(index) ? 1 : idleOpacity
      })
      showGuides(move, plan)
      move.ghost.visible = plan !== undefined
      if (plan !== undefined) move.ghost.position.copy(plan.offset)
      return plan?.offset
    },
    /** Puts the layers where their copy is; a click before any cursor move leaves them in place. */
    place: () => {
      if (move === undefined) return undefined
      const { targets, ghost } = move
      const offset = ghost.visible ? ghost.position.clone() : new Vector3()
      for (const target of targets) target.position.add(offset)
      finish()
      return { targets, offset }
    },
    cancel: finish,
    dispose: () => {
      finish()
      ghostMaterial.dispose()
    },
  }
}
