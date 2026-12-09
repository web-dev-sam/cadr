import CameraControls from 'camera-controls'
import {
  Box3,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  Sphere,
  Spherical,
  VSMShadowMap,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import type { Object3D } from 'three'

import type { Doc, Id, Vec3 } from '../document/types'
import type { SizedMesh } from '../kernel/api'
import { startNavigation } from './camera/navigation'
import { createViewCube } from './camera/viewCube'
import { startInspection } from './inspection'
import {
  createModels,
  isShown,
  listOtherBounds,
  measureShown,
} from './models/models'
import { createAxisGuide, createMoveTool } from './moveTool'
import type { AxisGuide } from './moveTool'
import { createStage, gridStep } from './stage'

CameraControls.install({
  THREE: {
    Vector2,
    Vector3,
    Vector4,
    Quaternion,
    Matrix4,
    Spherical,
    Box3,
    Sphere,
    Raycaster,
  },
})

export type Viewport = {
  /** Outlines the bed and paints the shapes that reach past it red. */
  showBed: (bed: Vec3) => void
  showDocument: (doc: Doc) => void
  showMeshes: (meshes: Record<Id, SizedMesh>) => void
  /** Selected layers are painted in the highlight colour, and holes drawn, only while editing. */
  showSelection: (ids: readonly Id[], isEditing: boolean) => void
  resize: (width: number, height: number) => void
  focusAll: () => void
  /** Slides the camera to the layer, keeping its angle and zoom; a layer still being built is followed once it shows. */
  focusLayer: (id: Id) => void
  frameSelection: () => void
  /** Slides the camera along with the selection after it moved, keeping its angle and zoom. */
  followSelection: () => void
  orbitBy: (azimuth: number, polar: number) => void
  zoomBy: (factor: number) => void
  /** Starts moving the selection; false when nothing selected is drawn. */
  startMove: () => boolean
  cancelMove: () => void
  /** Draws the axis a hovered property field changes; it follows the selection until cleared. */
  showAxis: (guide: AxisGuide | undefined) => void
  /** Paints the layer whose row the pointer is over in the tree, quieter than a selection. */
  showHovered: (id: Id | undefined) => void
  dispose: () => void
}

/** A shape inspected with Alt held, and the cursor over it in canvas pixels. */
export type Inspected = { id: Id; x: number; y: number }

export type ViewportEvents = {
  onPick: (id: Id | undefined) => void
  onMove: (ids: Id[], offset: Vec3) => void
  /** How far the moving copy is from the layers, undefined while it has no place. */
  onMovePreview: (offset: Vec3 | undefined) => void
  onInspect: (inspected: Inspected | undefined) => void
  onOffBed: (ids: Id[]) => void
}

/** A three.js view of the XY build plate, Z up, rendered only when something changed. */
export const createViewport = (
  canvas: HTMLCanvasElement,
  { onPick, onMove, onMovePreview, onInspect, onOffBed }: ViewportEvents,
): Viewport => {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    // Unlike a logarithmic buffer, keeps the polygon offset that puts highlighted faces in front.
    reversedDepthBuffer: true,
  })
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.autoClear = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  const scene = new Scene()
  const stage = createStage()
  const models = createModels()
  scene.add(stage.root, models.root, models.marks)
  const camera = new PerspectiveCamera(45, 1, 0.1, 100000)
  camera.up.set(0, 0, 1)
  const controls = new CameraControls(camera, canvas)
  controls.smoothTime = 0.12
  void controls.setLookAt(160, -220, 150, 0, 0, 0)
  const viewCube = createViewCube()
  const moveTool = createMoveTool({ parent: scene, camera, grid: gridStep })
  const axisGuide = createAxisGuide(scene)
  let guide: AxisGuide | undefined
  let selection: readonly Id[] = []
  let moving: Id[] = []
  let hasFramed = false
  let awaitedFocus: Id | undefined
  let shownOffBed: Id[] = []

  // A new layer has nothing drawn until the kernel builds it; a hidden one is never waited for.
  const focusLayer = (id: Id) => {
    const object = models.find(id)
    const isWaiting =
      object === undefined ||
      (isShown(object) && measureShown([object]).isEmpty())
    awaitedFocus = isWaiting ? id : undefined
    if (object !== undefined && !isWaiting) navigation.follow([object])
  }

  const findSelected = () =>
    selection.flatMap(id => {
      const object = models.find(id)
      return object === undefined ? [] : [object]
    })

  const navigation = startNavigation({
    canvas,
    camera,
    controls,
    models: models.root,
    viewCube,
    tool: {
      isActive: moveTool.isMoving,
      hover: (x, y, isShiftHeld) => {
        const offset = moveTool.follow(
          new Vector2(x, y),
          new Vector2(width, height),
          !isShiftHeld,
        )
        onMovePreview(
          offset === undefined ? undefined : [offset.x, offset.y, offset.z],
        )
        isStale = true
      },
      click: () => {
        const placed = moveTool.place()
        if (placed === undefined) return
        navigation.allowRightDrag(false)
        fitShadow()
        navigation.follow(placed.targets)
        const [x, y, z] = placed.offset.toArray()
        onMove(moving, [x, y, z])
      },
    },
    onPick: (picked: Object3D | undefined) => {
      onPick(picked === undefined ? undefined : models.findId(picked))
    },
    requestRender: () => {
      isStale = true
    },
  })
  let inspectedId: Id | undefined
  const inspection = startInspection({
    canvas,
    pick: navigation.pick,
    onInspect: (picked, x, y) => {
      const id = picked === undefined ? undefined : models.findId(picked)
      if (id !== inspectedId) {
        inspectedId = id
        models.showInspected(id)
        isStale = true
      }
      onInspect(id === undefined ? undefined : { id, x, y })
    },
  })
  let width = 1
  let height = 1

  let isStale = true
  controls.addEventListener('update', () => {
    isStale = true
  })
  let lastTime = 0
  renderer.setAnimationLoop(time => {
    controls.update((time - lastTime) / 1000)
    lastTime = time
    if (!isStale) return
    isStale = false
    renderer.clear()
    renderer.render(scene, camera)
    viewCube.render(renderer, camera, height)
  })

  const fitShadow = () => {
    const bounds = measureShown([models.root])
    if (!bounds.isEmpty())
      stage.fitShadow(bounds.getBoundingSphere(new Sphere()))
  }

  // The first time shapes appear the camera frames them, zoomed fully out; later changes leave it be.
  const showChange = () => {
    fitShadow()
    if (!hasFramed && !measureShown([models.root]).isEmpty()) {
      hasFramed = true
      navigation.focus([models.root])
      navigation.zoomBy(Number.POSITIVE_INFINITY)
    }
    if (awaitedFocus !== undefined) focusLayer(awaitedFocus)
    axisGuide.show(findSelected(), guide)
    const offBed = models.listOffBed()
    if (offBed.join() !== shownOffBed.join()) onOffBed(offBed)
    shownOffBed = offBed
    isStale = true
  }

  return {
    showBed: bed => {
      stage.showBed(bed)
      models.showBed(bed)
      showChange()
    },
    showDocument: doc => {
      models.showDocument(doc)
      showChange()
    },
    showMeshes: meshes => {
      models.showMeshes(meshes)
      showChange()
    },
    showSelection: (ids, isEditing) => {
      selection = ids
      models.showSelection(ids, isEditing)
      showChange()
    },
    resize: (newWidth, newHeight) => {
      width = Math.max(newWidth, 1)
      height = Math.max(newHeight, 1)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      viewCube.resize(width)
      isStale = true
    },
    focusAll: () => navigation.focus([models.root]),
    focusLayer,
    frameSelection: () => navigation.focus(findSelected()),
    followSelection: () => navigation.follow(findSelected()),
    orbitBy: navigation.orbitBy,
    zoomBy: navigation.zoomBy,
    startMove: () => {
      const targets = findSelected()
      const others = listOtherBounds(models.root, targets)
      if (!moveTool.start(targets, others)) return false
      moving = [...selection]
      navigation.allowRightDrag(true)
      navigation.refreshTool()
      isStale = true
      return true
    },
    cancelMove: () => {
      moveTool.cancel()
      navigation.allowRightDrag(false)
      isStale = true
    },
    showHovered: id => {
      models.showHovered(id)
      isStale = true
    },
    showAxis: shown => {
      guide = shown
      axisGuide.show(findSelected(), guide)
      isStale = true
    },
    dispose: () => {
      renderer.setAnimationLoop(null)
      navigation.stop()
      inspection.stop()
      controls.dispose()
      viewCube.dispose()
      moveTool.dispose()
      axisGuide.dispose()
      models.dispose()
      renderer.dispose()
    },
  }
}
