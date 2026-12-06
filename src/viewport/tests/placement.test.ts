import { Box3, PerspectiveCamera, Vector2, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { planMove, planPlaneMove } from '../placement'

const viewSize = new Vector2(1200, 800)
const bounds = new Box3(new Vector3(-5, -5, 0), new Vector3(5, 5, 10))

const placeCamera = (position: Vector3) => {
  const camera = new PerspectiveCamera(45, viewSize.x / viewSize.y, 0.01, 1e5)
  camera.up.set(0, 0, 1)
  camera.position.copy(position)
  camera.lookAt(0, 0, 5)
  camera.updateMatrixWorld()
  return camera
}

const projectToScreen = (camera: PerspectiveCamera, world: Vector3) => {
  const ndc = world.clone().project(camera)
  return new Vector2(
    ((ndc.x + 1) / 2) * viewSize.x,
    ((1 - ndc.y) / 2) * viewSize.y,
  )
}

const aimAt = (
  camera: PerspectiveCamera,
  world: Vector3,
  others: Box3[] = [],
) => ({
  camera,
  viewSize,
  cursor: projectToScreen(camera, world),
  bounds,
  grid: 10,
  others,
})

const camera = placeCamera(new Vector3(60, -80, 50))

describe('planMove', () => {
  it('slides along the axis under the cursor and puts the end facing the camera on the grid', () => {
    const plan = planMove(aimAt(camera, new Vector3(37, 0, 5)))
    expect(plan?.axes).toEqual([0])
    expect(plan?.offset.toArray()).toEqual([35, 0, 0])
  })

  it('holds the end at the far side of the axis when the camera looks from there', () => {
    const plan = planMove(aimAt(camera, new Vector3(0, -22, 5)))
    expect(plan?.axes).toEqual([1])
    // The camera sits at negative Y, so the -Y end (y = -5) follows the cursor to y = -20.
    expect(plan?.offset.toArray()).toEqual([0, -15, 0])
  })

  it('lifts the top to the grid line under the cursor', () => {
    const plan = planMove(aimAt(camera, new Vector3(0, 0, 23)))
    expect(plan?.axes).toEqual([2])
    expect(plan?.offset.toArray()).toEqual([0, 0, 10])
  })
})

describe('snapping', () => {
  const other = new Box3(new Vector3(30, 20, 0), new Vector3(50, 40, 20))

  it('lines the centre up with the side of another shape near the cursor, ahead of the grid', () => {
    const plan = planMove(aimAt(camera, new Vector3(35.5, 0, 5), [other]))
    expect(plan?.offset.toArray()).toEqual([30, 0, 0])
    expect(plan?.snaps).toEqual([{ axis: 0, value: 30, other }])
  })

  it('falls back to the grid when no side or centre is within a few pixels', () => {
    const plan = planMove(aimAt(camera, new Vector3(37, 0, 5), [other]))
    expect(plan?.offset.toArray()).toEqual([35, 0, 0])
    expect(plan?.snaps).toEqual([])
  })
})

describe('planPlaneMove', () => {
  it('puts the corner facing the camera, on the top face, on the grid point under the cursor', () => {
    const plan = planPlaneMove(aimAt(camera, new Vector3(33, -17, 10)))
    expect(plan?.axes).toEqual([0, 1])
    // The +X, -Y corner faces the camera: x = 5 lands on 30, y = -5 lands on -20, height stays.
    expect(plan?.offset.toArray()).toEqual([25, -15, 0])
  })
})
