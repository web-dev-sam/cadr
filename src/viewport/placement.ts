import { Box3, Raycaster, Vector2, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

export type MovePlan = { axis: number; offset: Vector3 }

type MoveRequest = {
  camera: PerspectiveCamera
  viewSize: Vector2
  cursor: Vector2
  bounds: Box3
  grid: number
}

const worldAxes = [
  new Vector3(1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, 0, 1),
]
const endOnLimit = 0.97
const axisReach = 1e5

const projectToScreen = (
  point: Vector3,
  camera: PerspectiveCamera,
  viewSize: Vector2,
) => {
  const ndc = point.clone().project(camera)
  return new Vector2(
    ((ndc.x + 1) / 2) * viewSize.x,
    ((1 - ndc.y) / 2) * viewSize.y,
  )
}

const measureScreenGap = (
  cursor: Vector2,
  from: Vector2,
  to: Vector2,
): number => {
  const along = to.clone().sub(from).normalize()
  const offset = cursor.clone().sub(from)
  return Math.abs(offset.x * along.y - offset.y * along.x)
}

/**
 * Where a shape goes along the world axis whose screen line passes closest to the cursor. Axes seen
 * end-on are skipped. The cursor holds the shape's end that faces the camera, so the shape stays
 * visible behind it, and that end lands on the grid.
 */
export const planMove = ({
  camera,
  viewSize,
  cursor,
  bounds,
  grid,
}: MoveRequest): MovePlan | undefined => {
  const center = bounds.getCenter(new Vector3())
  const toCenter = center.clone().sub(camera.position).normalize()
  const step = camera.position.distanceTo(center) * 0.01
  const centerOnScreen = projectToScreen(center, camera, viewSize)
  let chosen: { axis: number; direction: Vector3 } | undefined
  let nearestGap = Infinity
  for (const [index, direction] of worldAxes.entries()) {
    if (Math.abs(direction.dot(toCenter)) > endOnLimit) continue
    const ahead = center.clone().addScaledVector(direction, step)
    const gap = measureScreenGap(
      cursor,
      centerOnScreen,
      projectToScreen(ahead, camera, viewSize),
    )
    if (gap < nearestGap) {
      nearestGap = gap
      chosen = { axis: index, direction }
    }
  }
  if (chosen === undefined) return undefined
  const { axis, direction } = chosen

  const raycaster = new Raycaster()
  raycaster.setFromCamera(
    new Vector2(
      (cursor.x / viewSize.x) * 2 - 1,
      -(cursor.y / viewSize.y) * 2 + 1,
    ),
    camera,
  )
  const onAxis = new Vector3()
  raycaster.ray.distanceSqToSegment(
    center.clone().addScaledVector(direction, -axisReach),
    center.clone().addScaledVector(direction, axisReach),
    undefined,
    onAxis,
  )
  const facesCamera =
    camera.position.getComponent(axis) >= center.getComponent(axis)
  const end = (facesCamera ? bounds.max : bounds.min).getComponent(axis)
  const landing = Math.round(onAxis.getComponent(axis) / grid) * grid
  return {
    axis,
    offset: new Vector3().setComponent(axis, landing - end),
  }
}
