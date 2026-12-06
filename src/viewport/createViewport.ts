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
import type { MeshBuffers } from '../kernel/api'
import { createModels, measureShown } from './models'
import { createMoveTool } from './moveTool'
import { startNavigation } from './navigation'
import { createStage, gridStep } from './stage'
import { createViewCube } from './viewCube'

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
  showDocument: (doc: Doc) => void
  showMeshes: (meshes: Record<Id, MeshBuffers>) => void
  /** Selected layers are painted in the highlight colour only while `isShown` (edit mode). */
  showSelection: (ids: readonly Id[], isShown: boolean) => void
  resize: (width: number, height: number) => void
  focusAll: () => void
  /** Slides the camera to the layer, keeping its angle and zoom. */
  focusLayer: (id: Id) => void
  frameSelection: () => void
  orbitBy: (azimuth: number, polar: number) => void
  zoomBy: (factor: number) => void
  /** Starts moving the selection; false when nothing selected is drawn. */
  startMove: () => boolean
  cancelMove: () => void
  dispose: () => void
}

type ViewportEvents = {
  onPick: (id: Id | undefined) => void
  onMove: (ids: Id[], offset: Vec3) => void
}

/** A three.js view of the XY build plate, Z up, rendered only when something changed. */
export const createViewport = (
  canvas: HTMLCanvasElement,
  { onPick, onMove }: ViewportEvents,
): Viewport => {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    logarithmicDepthBuffer: true,
  })
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.autoClear = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  const scene = new Scene()
  const stage = createStage()
  const models = createModels()
  scene.add(stage.root, models.root)
  const camera = new PerspectiveCamera(45, 1, 0.01, 100000)
  camera.up.set(0, 0, 1)
  const controls = new CameraControls(camera, canvas)
  controls.smoothTime = 0.12
  void controls.setLookAt(160, -220, 150, 0, 0, 0)
  const viewCube = createViewCube()
  const moveTool = createMoveTool({ parent: scene, camera, grid: gridStep })
  let selection: readonly Id[] = []
  let moving: Id[] = []
  let hasFramed = false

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
        moveTool.follow(
          new Vector2(x, y),
          new Vector2(width, height),
          !isShiftHeld,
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

  // The first time shapes appear the camera frames them; later changes leave it where it is.
  const showChange = () => {
    fitShadow()
    if (!hasFramed && !measureShown([models.root]).isEmpty()) {
      hasFramed = true
      navigation.focus([models.root])
    }
    isStale = true
  }

  return {
    showDocument: doc => {
      models.showDocument(doc)
      showChange()
    },
    showMeshes: meshes => {
      models.showMeshes(meshes)
      showChange()
    },
    showSelection: (ids, isShown) => {
      selection = ids
      models.showSelection(ids, isShown)
      isStale = true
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
    focusLayer: id => {
      const object = models.find(id)
      if (object !== undefined) navigation.follow([object])
    },
    frameSelection: () => navigation.focus(findSelected()),
    orbitBy: navigation.orbitBy,
    zoomBy: navigation.zoomBy,
    startMove: () => {
      if (!moveTool.start(findSelected())) return false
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
    dispose: () => {
      renderer.setAnimationLoop(null)
      navigation.stop()
      controls.dispose()
      viewCube.dispose()
      moveTool.dispose()
      models.dispose()
      renderer.dispose()
    },
  }
}
