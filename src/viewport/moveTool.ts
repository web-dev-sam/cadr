import {
  Box3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Sphere,
  Vector2,
} from 'three'
import type { Object3D, PerspectiveCamera } from 'three'

import { planMove } from './placement'

type MoveSetup = {
  parent: Object3D
  camera: PerspectiveCamera
  grid: number
}

type Move = {
  shape: Mesh
  bounds: Box3
  ghost: Mesh
  axes: Group
}

const axisColors = [0xe5484d, 0x30a46c, 0x0090ff]
const idleOpacity = 0.3

const createAxes = (bounds: Box3) => {
  const sphere = bounds.getBoundingSphere(new Sphere())
  const geometry = new CylinderGeometry(
    sphere.radius * 0.012,
    sphere.radius * 0.012,
    sphere.radius * 8,
    8,
  )
  const axes = new Group()
  axes.position.copy(sphere.center)
  axisColors.forEach((color, index) => {
    const line = new Mesh(
      geometry,
      new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: idleOpacity,
        depthTest: false,
      }),
    )
    // CylinderGeometry runs along Y.
    if (index === 0) line.rotation.z = Math.PI / 2
    if (index === 2) line.rotation.x = Math.PI / 2
    line.renderOrder = 1
    axes.add(line)
  })
  return axes
}

const disposeAxes = (axes: Group) => {
  for (const line of axes.children) {
    if (!(line instanceof Mesh)) continue
    line.geometry.dispose()
    if (line.material instanceof MeshBasicMaterial) line.material.dispose()
  }
}

/** Moves one shape along a world axis: a faint copy follows the cursor until a click places it. */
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

  return {
    isMoving: () => move !== undefined,
    start: (shape: Mesh) => {
      finish()
      const bounds = new Box3().setFromObject(shape)
      const ghost = new Mesh(shape.geometry, ghostMaterial)
      ghost.position.copy(shape.position)
      ghost.visible = false
      const axes = createAxes(bounds)
      parent.add(ghost, axes)
      move = { shape, bounds, ghost, axes }
    },
    follow: (cursor: Vector2, viewSize: Vector2) => {
      if (move === undefined) return
      const plan = planMove({
        camera,
        viewSize,
        cursor,
        bounds: move.bounds,
        grid,
      })
      move.axes.children.forEach((line, index) => {
        if (line instanceof Mesh && line.material instanceof MeshBasicMaterial)
          line.material.opacity = index === plan?.axis ? 1 : idleOpacity
      })
      move.ghost.visible = plan !== undefined
      if (plan !== undefined)
        move.ghost.position.copy(move.shape.position).add(plan.offset)
    },
    /** Puts the shape where its copy is and returns it; a click before any cursor move keeps it in place. */
    place: () => {
      if (move === undefined) return undefined
      const { shape, ghost } = move
      if (ghost.visible) shape.position.copy(ghost.position)
      finish()
      return shape
    },
    cancel: finish,
    dispose: () => {
      finish()
      ghostMaterial.dispose()
    },
  }
}
