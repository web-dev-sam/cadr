import CameraControls from 'camera-controls'
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  Sphere,
  Spherical,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'

import type { MeshBuffers } from '../kernel/api'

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
  showMesh: (buffers: MeshBuffers) => void
  resize: (width: number, height: number) => void
  dispose: () => void
}

const createGrid = () => {
  const grid = new GridHelper(200, 20, 0x888888, 0x888888)
  grid.rotation.x = Math.PI / 2
  grid.material.transparent = true
  grid.material.opacity = 0.35
  return grid
}

const createLights = () => {
  const sky = new HemisphereLight(0xffffff, 0x8899aa, 2)
  sky.position.set(0, 0, 1)
  const sun = new DirectionalLight(0xffffff, 1.5)
  sun.position.set(80, -60, 140)
  return [sky, sun]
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
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(window.devicePixelRatio)
  const scene = new Scene()
  scene.add(createGrid(), ...createLights())
  const camera = new PerspectiveCamera(45, 1, 0.1, 5000)
  camera.up.set(0, 0, 1)
  const controls = new CameraControls(camera, canvas)
  void controls.setLookAt(120, -160, 110, 0, 0, 0)
  const material = new MeshStandardMaterial({ color: 0x8aa4c8 })
  const model = new Mesh(new BufferGeometry(), material)
  scene.add(model)

  let isStale = true
  let lastTime = 0
  renderer.setAnimationLoop(time => {
    const moved = controls.update((time - lastTime) / 1000)
    lastTime = time
    if (!moved && !isStale) return
    renderer.render(scene, camera)
    isStale = false
  })

  return {
    showMesh: buffers => {
      model.geometry.dispose()
      model.geometry = buildGeometry(buffers)
      void controls.fitToSphere(model, true)
      isStale = true
    },
    resize: (width, height) => {
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(height, 1)
      camera.updateProjectionMatrix()
      isStale = true
    },
    dispose: () => {
      renderer.setAnimationLoop(null)
      controls.dispose()
      model.geometry.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}
