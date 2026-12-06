import CameraControls from 'camera-controls'
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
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

import type { MeshBuffers } from '../kernel/api'
import { startNavigation } from './navigation'
import { createStage } from './stage'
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
  showMeshes: (meshes: MeshBuffers[]) => void
  resize: (width: number, height: number) => void
  focusAll: () => void
  orbitBy: (azimuth: number, polar: number) => void
  zoomBy: (factor: number) => void
  dispose: () => void
}

const buildGeometry = ({ vertices, normals, triangles }: MeshBuffers) => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(vertices, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setIndex(new BufferAttribute(triangles, 1))
  return geometry
}

/** A three.js view of the XY build plate, Z up, rendered only when something changed. */
export const createViewport = (canvas: HTMLCanvasElement): Viewport => {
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
  const models = new Group()
  scene.add(stage.root, models)
  const material = new MeshStandardMaterial({ color: 0x8aa4c8, roughness: 0.6 })
  const focusedMaterial = new MeshStandardMaterial({
    color: 0x5b8de0,
    roughness: 0.6,
  })
  const camera = new PerspectiveCamera(45, 1, 0.01, 100000)
  camera.up.set(0, 0, 1)
  const controls = new CameraControls(camera, canvas)
  controls.smoothTime = 0.12
  void controls.setLookAt(160, -220, 150, 0, 0, 0)
  const viewCube = createViewCube()
  const navigation = startNavigation({
    canvas,
    camera,
    controls,
    models,
    viewCube,
    onFocus: focused => {
      for (const model of models.children) {
        if (model instanceof Mesh)
          model.material = model === focused ? focusedMaterial : material
      }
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

  return {
    showMeshes: meshes => {
      for (const model of models.children) {
        if (model instanceof Mesh) model.geometry.dispose()
      }
      models.clear()
      for (const buffers of meshes) {
        const model = new Mesh(buildGeometry(buffers), material)
        model.castShadow = true
        models.add(model)
      }
      stage.fitShadow(
        new Box3().setFromObject(models).getBoundingSphere(new Sphere()),
      )
      navigation.focus(models)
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
    focusAll: () => navigation.focus(models),
    orbitBy: navigation.orbitBy,
    zoomBy: navigation.zoomBy,
    dispose: () => {
      renderer.setAnimationLoop(null)
      navigation.stop()
      controls.dispose()
      viewCube.dispose()
      for (const model of models.children) {
        if (model instanceof Mesh) model.geometry.dispose()
      }
      material.dispose()
      focusedMaterial.dispose()
      renderer.dispose()
    },
  }
}
