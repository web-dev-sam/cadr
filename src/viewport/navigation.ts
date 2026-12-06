import CameraControls from 'camera-controls'
import { Box3, Raycaster, Sphere, Vector2, Vector3 } from 'three'
import type { Object3D, PerspectiveCamera } from 'three'

import type { ViewCube } from './viewCube'

type NavigationSetup = {
  canvas: HTMLCanvasElement
  camera: PerspectiveCamera
  controls: CameraControls
  models: Object3D
  viewCube: ViewCube
  onFocus: (focused: Object3D) => void
}

export type Navigation = {
  focus: (target: Object3D) => void
  orbitBy: (azimuth: number, polar: number) => void
  zoomBy: (factor: number) => void
  stop: () => void
}

const clickSlop = 4
// Distance limits, as multiples of the distance that just fits a sphere on screen.
const closestFit = 0.6
const farthestFit = 2
const poleGap = 0.001

const measureSphere = (target: Object3D) =>
  new Box3().setFromObject(target).getBoundingSphere(new Sphere())

/**
 * Keeps the camera on the focused shape: left-drag orbits around its centre, the wheel moves towards
 * it, and the camera never goes inside it nor so far that the scene is lost. A click focuses.
 */
export const startNavigation = ({
  canvas,
  camera,
  controls,
  models,
  viewCube,
  onFocus,
}: NavigationSetup): Navigation => {
  const { ACTION } = CameraControls
  controls.mouseButtons.left = ACTION.ROTATE
  controls.mouseButtons.middle = ACTION.NONE
  controls.mouseButtons.right = ACTION.NONE
  controls.mouseButtons.wheel = ACTION.DOLLY
  controls.touches.one = ACTION.TOUCH_ROTATE
  controls.touches.two = ACTION.TOUCH_DOLLY
  controls.touches.three = ACTION.NONE
  controls.dollyToCursor = false
  controls.azimuthRotateSpeed = 0.5
  controls.polarRotateSpeed = 0.5

  let press: { pointerId: number; x: number; y: number } | undefined

  const toCanvas = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }
  const pickModel = (x: number, y: number) => {
    const raycaster = new Raycaster()
    raycaster.setFromCamera(
      new Vector2(
        (x / canvas.clientWidth) * 2 - 1,
        -(y / canvas.clientHeight) * 2 + 1,
      ),
      camera,
    )
    return raycaster.intersectObjects(models.children, false)[0]?.object
  }
  const readEndDistance = () =>
    controls
      .getPosition(new Vector3(), true)
      .distanceTo(controls.getTarget(new Vector3(), true))

  const focus = (target: Object3D) => {
    const sphere = measureSphere(target)
    const scene = measureSphere(models)
    if (sphere.isEmpty() || scene.isEmpty()) return
    controls.minDistance =
      controls.getDistanceToFitSphere(sphere.radius) * closestFit
    controls.maxDistance =
      controls.getDistanceToFitSphere(scene.radius) * farthestFit
    void controls.fitToSphere(sphere, true)
    onFocus(target)
  }

  // Straight down or up keeps the front of the plate at the bottom of the screen.
  const lookFrom = (direction: Vector3) => {
    const facing = direction.clone()
    if (facing.x === 0 && facing.y === 0) facing.y = -poleGap
    const target = controls.getTarget(new Vector3(), true)
    const position = target
      .clone()
      .addScaledVector(facing.normalize(), readEndDistance())
    void controls.setLookAt(
      position.x,
      position.y,
      position.z,
      target.x,
      target.y,
      target.z,
      true,
    )
  }

  const startPress = (event: PointerEvent) => {
    if (event.button !== 0) return
    press = { pointerId: event.pointerId, ...toCanvas(event) }
  }

  const endPress = (event: PointerEvent) => {
    if (press === undefined || press.pointerId !== event.pointerId) return
    const { x, y } = toCanvas(event)
    const isClick = Math.hypot(x - press.x, y - press.y) < clickSlop
    press = undefined
    if (!isClick) return
    if (viewCube.contains(x, y)) {
      const direction = viewCube.pickDirection(x, y)
      if (direction !== undefined) lookFrom(direction)
      return
    }
    focus(pickModel(x, y) ?? models)
  }

  const showHoverCursor = (event: PointerEvent) => {
    if (event.buttons !== 0) return
    const { x, y } = toCanvas(event)
    const isClickable = viewCube.contains(x, y) || pickModel(x, y) !== undefined
    canvas.style.cursor = isClickable ? 'pointer' : ''
  }

  const preventMenu = (event: Event) => event.preventDefault()

  canvas.addEventListener('pointerdown', startPress)
  canvas.addEventListener('pointerup', endPress)
  canvas.addEventListener('pointercancel', endPress)
  canvas.addEventListener('pointermove', showHoverCursor)
  canvas.addEventListener('contextmenu', preventMenu)

  return {
    focus,
    orbitBy: (azimuth, polar) => {
      void controls.rotate(azimuth, polar, true)
    },
    zoomBy: factor => {
      void controls.dollyTo(readEndDistance() * factor, true)
    },
    stop: () => {
      canvas.removeEventListener('pointerdown', startPress)
      canvas.removeEventListener('pointerup', endPress)
      canvas.removeEventListener('pointercancel', endPress)
      canvas.removeEventListener('pointermove', showHoverCursor)
      canvas.removeEventListener('contextmenu', preventMenu)
    },
  }
}
