import { Box3, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

/** The world axes the move runs along, by index (0 is X), and how far the shape goes. */
export type MovePlan = { axes: number[]; offset: Vector3 }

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
const grazingLimit = 0.05
const axisReach = 1e5
const plateNormal = new Vector3(0, 0, 1)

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

const castRay = (
  camera: PerspectiveCamera,
  viewSize: Vector2,
  cursor: Vector2,
) => {
  const raycaster = new Raycaster()
  raycaster.setFromCamera(
    new Vector2(
      (cursor.x / viewSize.x) * 2 - 1,
      -(cursor.y / viewSize.y) * 2 + 1,
    ),
    camera,
  )
  return raycaster.ray
}

/** How far the camera-facing end along `axis` goes to land on the grid at `target`, so the cursor never hides the shape. */
const measureLanding = (
  { camera, bounds, grid }: MoveRequest,
  axis: number,
  target: number,
) => {
  const facesCamera =
    camera.position.getComponent(axis) >=
    bounds.getCenter(new Vector3()).getComponent(axis)
  const end = (facesCamera ? bounds.max : bounds.min).getComponent(axis)
  return Math.round(target / grid) * grid - end
}

/** Slides along the axis drawn nearest the cursor (never one seen end-on); see `measureLanding`. */
export const planMove = (request: MoveRequest): MovePlan | undefined => {
  const { camera, viewSize, cursor, bounds } = request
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

  const onAxis = new Vector3()
  castRay(camera, viewSize, cursor).distanceSqToSegment(
    center.clone().addScaledVector(direction, -axisReach),
    center.clone().addScaledVector(direction, axisReach),
    undefined,
    onAxis,
  )
  const landing = measureLanding(request, axis, onAxis.getComponent(axis))
  return {
    axes: [axis],
    offset: new Vector3().setComponent(axis, landing),
  }
}

/** Slides on the horizontal plane through the camera-facing top or bottom; nothing when grazing. */
export const planPlaneMove = (request: MoveRequest): MovePlan | undefined => {
  const { camera, viewSize, cursor, bounds } = request
  const ray = castRay(camera, viewSize, cursor)
  if (Math.abs(ray.direction.z) < grazingLimit) return undefined
  const isAbove = camera.position.z >= bounds.getCenter(new Vector3()).z
  const height = isAbove ? bounds.max.z : bounds.min.z
  const onPlane = ray.intersectPlane(
    new Plane(plateNormal, -height),
    new Vector3(),
  )
  if (onPlane === null) return undefined
  return {
    axes: [0, 1],
    offset: new Vector3(
      measureLanding(request, 0, onPlane.x),
      measureLanding(request, 1, onPlane.y),
      0,
    ),
  }
}
