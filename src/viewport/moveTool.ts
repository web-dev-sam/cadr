import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  Sphere,
  Vector3,
} from 'three'
import type { Box3, Object3D, PerspectiveCamera, Vector2 } from 'three'

import { measureShown } from './models'
import { planMove, planPlaneMove } from './placement'

type MoveSetup = {
  parent: Object3D
  camera: PerspectiveCamera
  grid: number
}

type Move = {
  targets: readonly Object3D[]
  bounds: Box3
  ghost: Group
  axes: Group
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
    parent.remove(move.ghost, move.axes)
    disposeAxes(move.axes)
    move = undefined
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
    /** False when nothing of `targets` is drawn, so there is nothing to move. */
    start: (targets: readonly Object3D[]) => {
      finish()
      const bounds = measureShown(targets)
      if (bounds.isEmpty()) return false
      const ghost = createGhost(targets)
      const axes = createAxes(bounds)
      parent.add(ghost, axes)
      move = { targets, bounds, ghost, axes }
      return true
    },
    follow: (cursor: Vector2, viewSize: Vector2, isPlanar: boolean) => {
      if (move === undefined) return
      const request = { camera, viewSize, cursor, bounds: move.bounds, grid }
      const plan = isPlanar ? planPlaneMove(request) : planMove(request)
      move.axes.children.forEach((line, index) => {
        line.visible = !isPlanar || index !== 2
        if (line instanceof Line && line.material instanceof LineBasicMaterial)
          line.material.opacity = plan?.axes.includes(index) ? 1 : idleOpacity
      })
      move.ghost.visible = plan !== undefined
      if (plan !== undefined) move.ghost.position.copy(plan.offset)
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
