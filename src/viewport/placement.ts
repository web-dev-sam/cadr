import { Box3, MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

/** A side or the centre of the moving layers lined up with `value` on `axis`, a side or centre of `other`. */
type Snap = { axis: number; value: number; other: Box3 }

/** The world axes the move runs along, by index (0 is X), how far the shape goes, and what it lined up with. */
export type MovePlan = { axes: number[]; offset: Vector3; snaps: Snap[] }

type MoveRequest = {
  camera: PerspectiveCamera
  viewSize: Vector2
  cursor: Vector2
  bounds: Box3
  grid: number
  others: readonly Box3[]
}

type Landing = { offset: number; snap: Snap | undefined }

const worldAxes = [
  new Vector3(1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, 0, 1),
]
const endOnLimit = 0.97
const grazingLimit = 0.05
const axisReach = 1e5
const plateNormal = new Vector3(0, 0, 1)
const snapPixels = 8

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

const listFeatures = (box: Box3, axis: number) => {
  const low = box.min.getComponent(axis)
  const high = box.max.getComponent(axis)
  return [low, (low + high) / 2, high]
}

// Snapping reaches a fixed number of pixels, so it feels the same at any zoom.
const measurePixel = ({ camera, viewSize, bounds }: MoveRequest) =>
  (camera.position.distanceTo(bounds.getCenter(new Vector3())) *
    2 *
    Math.tan(MathUtils.degToRad(camera.fov) / 2)) /
  viewSize.y

/** The side or centre nearest to lining up with another shape's, within a few pixels of where the cursor puts it. */
const findSnap = (request: MoveRequest, axis: number, free: number) => {
  let nearest = snapPixels * measurePixel(request)
  let found: Landing | undefined
  for (const other of request.others) {
    for (const value of listFeatures(other, axis)) {
      for (const feature of listFeatures(request.bounds, axis)) {
        const gap = Math.abs(value - feature - free)
        if (gap >= nearest) continue
        nearest = gap
        found = { offset: value - feature, snap: { axis, value, other } }
      }
    }
  }
  return found
}

/** Lined up with another shape when one is near, else the camera-facing end on the grid, so the cursor never hides the shape. */
const measureLanding = (
  request: MoveRequest,
  axis: number,
  target: number,
): Landing => {
  const { camera, bounds, grid } = request
  const facesCamera =
    camera.position.getComponent(axis) >=
    bounds.getCenter(new Vector3()).getComponent(axis)
  const end = (facesCamera ? bounds.max : bounds.min).getComponent(axis)
  return (
    findSnap(request, axis, target - end) ?? {
      offset: Math.round(target / grid) * grid - end,
      snap: undefined,
    }
  )
}

const listSnaps = (landings: Landing[]) =>
  landings.flatMap(({ snap }) => (snap === undefined ? [] : [snap]))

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
    offset: new Vector3().setComponent(axis, landing.offset),
    snaps: listSnaps([landing]),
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
  const alongX = measureLanding(request, 0, onPlane.x)
  const alongY = measureLanding(request, 1, onPlane.y)
  return {
    axes: [0, 1],
    offset: new Vector3(alongX.offset, alongY.offset, 0),
    snaps: listSnaps([alongX, alongY]),
  }
}
