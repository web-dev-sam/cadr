import {
  BoxGeometry,
  CanvasTexture,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import type { PerspectiveCamera, WebGLRenderer } from 'three'

const idleSize = 96
const hoverSize = 144
const margin = 16
const cornerZone = 0.55
// Just outside the cube's faces at ±1, so the mark draws over them.
const markReach = 1.02

// BoxGeometry's face order (+x, -x, +y, -y, +z, -z) before the cube turns from Y-up to Z-up.
const labels = ['RIGHT', 'LEFT', 'TOP', 'BOTTOM', 'FRONT', 'BACK']

const createLabel = (text: string) => {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const pen = canvas.getContext('2d')
  if (pen !== null) {
    pen.fillStyle = '#e8eaef'
    pen.fillRect(0, 0, 256, 256)
    pen.fillStyle = '#3a3f4b'
    pen.font = '600 48px system-ui, sans-serif'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.fillText(text, 128, 128)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return new MeshBasicMaterial({ map: texture })
}

export type ViewCube = {
  resize: (width: number) => void
  contains: (x: number, y: number) => boolean
  /** The view direction for the face, edge or corner under the pixel, as a vector of -1, 0, 1. */
  pickDirection: (x: number, y: number) => Vector3 | undefined
  /** Marks the face, edge or corner a click at the pixel would pick; true when the mark changed. */
  showHover: (x: number, y: number) => boolean
  render: (
    renderer: WebGLRenderer,
    viewCamera: PerspectiveCamera,
    height: number,
  ) => void
  dispose: () => void
}

/** A labelled cube in the top-right corner that mirrors the camera; its faces, edges and corners are views. */
export const createViewCube = (): ViewCube => {
  const scene = new Scene()
  const geometry = new BoxGeometry(2, 2, 2)
  const materials = labels.map(createLabel)
  const cube = new Mesh(geometry, materials)
  cube.rotation.x = Math.PI / 2
  const edges = new LineSegments(
    new EdgesGeometry(geometry),
    new LineBasicMaterial({ color: 0x7a8090 }),
  )
  cube.add(edges)
  scene.add(cube)
  // The surface points that snap to one direction fill one axis-aligned box of the cube.
  const mark = new Mesh(
    new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({
      color: 0xe5484d,
      transparent: true,
      opacity: 0.55,
    }),
  )
  mark.visible = false
  scene.add(mark)
  const camera = new OrthographicCamera(-1.9, 1.9, 1.9, -1.9, 0.1, 20)
  let canvasWidth = 0
  let marked = ''
  let size = idleSize

  const toCubeNdc = (x: number, y: number) =>
    new Vector2(
      ((x - (canvasWidth - margin - size)) / size) * 2 - 1,
      -((y - margin) / size) * 2 + 1,
    )

  const isInside = (x: number, y: number) => {
    const ndc = toCubeNdc(x, y)
    return Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1
  }

  const pickDirection = (x: number, y: number) => {
    const raycaster = new Raycaster()
    raycaster.setFromCamera(toCubeNdc(x, y), camera)
    const [hit] = raycaster.intersectObject(cube, false)
    if (hit === undefined) return undefined
    const snap = (part: number) =>
      Math.abs(part) > cornerZone ? Math.sign(part) : 0
    return new Vector3(snap(hit.point.x), snap(hit.point.y), snap(hit.point.z))
  }

  return {
    resize: (width: number) => {
      canvasWidth = width
    },
    contains: isInside,
    pickDirection,
    showHover: (x, y) => {
      const isOver = isInside(x, y)
      const lastSize = size
      size = isOver ? hoverSize : idleSize
      const direction = isOver ? pickDirection(x, y) : undefined
      const key = direction?.toArray().join() ?? ''
      if (key === marked) return size !== lastSize
      marked = key
      mark.visible = direction !== undefined
      if (direction === undefined) return true
      for (const axis of [0, 1, 2]) {
        const side = direction.getComponent(axis)
        mark.scale.setComponent(
          axis,
          side === 0 ? cornerZone * 2 : markReach - cornerZone,
        )
        mark.position.setComponent(axis, (side * (markReach + cornerZone)) / 2)
      }
      return true
    },
    render: (renderer, viewCamera, height) => {
      const facing = new Vector3().setFromMatrixColumn(
        viewCamera.matrixWorld,
        2,
      )
      camera.position.copy(facing).multiplyScalar(5)
      camera.quaternion.copy(viewCamera.quaternion)
      const bottom = height - margin - size
      renderer.setScissorTest(true)
      renderer.setScissor(canvasWidth - margin - size, bottom, size, size)
      renderer.setViewport(canvasWidth - margin - size, bottom, size, size)
      renderer.clearDepth()
      renderer.render(scene, camera)
      renderer.setScissorTest(false)
      renderer.setViewport(0, 0, canvasWidth, height)
    },
    dispose: () => {
      geometry.dispose()
      mark.geometry.dispose()
      mark.material.dispose()
      edges.geometry.dispose()
      edges.material.dispose()
      for (const material of materials) {
        material.map?.dispose()
        material.dispose()
      }
    },
  }
}
