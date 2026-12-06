import {
  BufferGeometry,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  PlaneGeometry,
  ShadowMaterial,
  Vector3,
} from 'three'
import type { Sphere } from 'three'

import type { Vec3 } from '../document/types'

const sunDirection = new Vector3(0.25, -0.35, 1).normalize()
const plateSize = 400
export const gridStep = 10

const createGrid = (size: number, cells: number, opacity: number) => {
  const grid = new GridHelper(size, cells, 0x888888, 0x888888)
  grid.rotation.x = Math.PI / 2
  grid.material.transparent = true
  grid.material.opacity = opacity
  grid.material.depthWrite = false
  return grid
}

/** The build plate: grids, lights, and a floor that only shows the soft shadow under the models. */
export const createStage = () => {
  const root = new Group()
  const sky = new HemisphereLight(0xffffff, 0x8899aa, 1.6)
  sky.position.set(0, 0, 1)
  const sun = new DirectionalLight(0xffffff, 1.8)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 24
  sun.shadow.blurSamples = 24
  const floor = new Mesh(
    new PlaneGeometry(4000, 4000),
    new ShadowMaterial({ opacity: 0.18 }),
  )
  floor.position.z = -0.05
  floor.receiveShadow = true
  const bedOutline = new LineLoop(
    new BufferGeometry(),
    new LineBasicMaterial({ color: 0x475569 }),
  )
  bedOutline.position.z = 0.02
  root.add(
    createGrid(plateSize, plateSize / gridStep, 0.18),
    createGrid(plateSize, plateSize / (gridStep * 5), 0.35),
    floor,
    bedOutline,
    sky,
    sun,
    sun.target,
  )

  return {
    root,
    /** Outlines the bed, centred on the plate. */
    showBed: ([width, depth]: Vec3) => {
      bedOutline.geometry.dispose()
      bedOutline.geometry = new BufferGeometry().setFromPoints(
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(
          ([x = 0, y = 0]) => new Vector3((x * width) / 2, (y * depth) / 2, 0),
        ),
      )
    },
    fitShadow: (bounds: Sphere) => {
      const reach = Math.max(bounds.radius, 1)
      sun.target.position.copy(bounds.center)
      sun.position.copy(bounds.center).addScaledVector(sunDirection, reach * 3)
      const shadowCamera = sun.shadow.camera
      shadowCamera.left = -reach * 1.5
      shadowCamera.right = reach * 1.5
      shadowCamera.top = reach * 1.5
      shadowCamera.bottom = -reach * 1.5
      shadowCamera.near = reach * 0.5
      shadowCamera.far = reach * 6
      shadowCamera.updateProjectionMatrix()
    },
  }
}
